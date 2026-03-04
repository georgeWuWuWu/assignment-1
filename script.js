// 使用 "严格模式" 确保代码质量和安全
"use strict";

// 确保在整个 DOM 加载完毕后才执行脚本
document.addEventListener('DOMContentLoaded', () => {

    // --- 元素批量获取 ---
    const getEl = (id) => document.getElementById(id);
    const taskInput = getEl('task-input');
    const addTaskBtn = getEl('add-task-btn');
    const taskList = getEl('task-list');
    const emptyTasksMessage = getEl('empty-tasks-message');
    const clearAllBtn = getEl('clear-all-btn');
    const timerDisplay = getEl('timer-display');
    const timerModeDisplay = getEl('timer-mode');
    const startBtn = getEl('start-btn');
    const resetBtn = getEl('reset-btn');
    const totalTimeDisplay = getEl('total-time');
    const completedPomodorosDisplay = getEl('completed-pomodoros');
    const alarmSound = getEl('alarm-sound');
    const pomodoroCard = document.querySelector('.pomodoro-card');
    const toast = getEl('toast-notification');

    // --- 全局状态变量 ---
    let tasks = []; // 任务数组, 结构: { id: number, text: string, completed: boolean }
    let timerInterval = null; // 计时器
    let timeLeft = 25 * 60; // 默认25分钟
    let isStudySession = true; // true: 学习时间, false: 休息时间
    let isRunning = false; // 计时器是否运行中
    let completedPomodoros = 0; // 完成的番茄钟数量

    // --- localStorage 键名 ---
    const STORAGE_KEYS = {
        tasks: 'learningStationTasks',
        pomodoros: 'learningStationPomodoros',
    };

    // --- 通用函数 ---

    /**
     * @description 显示一个 Toast 提示
     * @param {string} message - 提示信息
     * @param {string} type - 'success' 或 'error'
     */
    function showToast(message, type = 'success') {
        toast.textContent = message;
        toast.className = `toast show ${type}`;
        setTimeout(() => {
            toast.className = 'toast';
        }, 3000); // 3秒后自动隐藏
    }

    /**
     * @description 安全地操作 localStorage
     * @param {'get'|'set'} action - 'get' 或 'set'
     * @param {string} key - 键名
     * @param {any} [value] - 需要存储的值 (仅限 'set' 操作)
     * @returns {any} - 获取到的值 (仅限 'get' 操作)
     */
    function safeLocalStorage(action, key, value) {
        try {
            if (action === 'get') {
                return localStorage.getItem(key);
            } else if (action === 'set') {
                localStorage.setItem(key, value);
            }
        } catch (error) {
            console.error('localStorage 操作失败:', error);
            showToast('数据存储异常，请检查浏览器设置', 'error');
            return null;
        }
    }
    
    // --- 任务管理模块 ---

    /**
     * @description 渲染所有任务到 DOM
     */
    function renderTasks() {
        taskList.innerHTML = ''; // 清空
        if (tasks.length === 0) {
            emptyTasksMessage.style.display = 'block';
            clearAllBtn.classList.add('hidden');
        } else {
            emptyTasksMessage.style.display = 'none';
            clearAllBtn.classList.remove('hidden');
            tasks.forEach(task => {
                const li = document.createElement('li');
                li.className = task.completed ? 'completed' : '';
                li.dataset.id = task.id;
                
                li.innerHTML = `
                    <div class="task-checkbox" role="button" aria-label="标记任务">
                        <i class="fa-solid fa-check"></i>
                    </div>
                    <span class="task-text">${task.text}</span>
                    <button class="delete-btn" aria-label="删除任务"><i class="fa-solid fa-trash-can"></i></button>
                `;
                taskList.appendChild(li);
            });
        }
    }

    /**
     * @description 添加一个新任务
     */
    function addTask() {
        const text = taskInput.value.trim();
        if (text) {
            const newTask = {
                id: Date.now(), // 使用时间戳作为唯一ID
                text: text,
                completed: false
            };
            tasks.push(newTask);
            taskInput.value = '';
            saveAndRenderTasks();
            showToast('任务已添加');
        } else {
            showToast('任务内容不能为空', 'error');
        }
    }
    
    /**
     * @description 处理任务列表的点击事件 (事件委托)
     * @param {Event} e - 点击事件对象
     */
    function handleTaskListClick(e) {
        const target = e.target.closest('li');
        if (!target) return;
        const taskId = Number(target.dataset.id);

        if (e.target.closest('.delete-btn')) {
            // 点击了删除按钮
            tasks = tasks.filter(task => task.id !== taskId);
            saveAndRenderTasks();
            showToast('任务已删除');
        } else {
            // 点击了任务本身或复选框，切换完成状态
            const task = tasks.find(task => task.id === taskId);
            if(task) {
                task.completed = !task.completed;
                saveAndRenderTasks();
            }
        }
    }

    /**
     * @description 清空所有任务
     */
    function clearAllTasks() {
        if (tasks.length > 0 && confirm('确定要清空所有任务吗？此操作不可撤销。')) {
            tasks = [];
            saveAndRenderTasks();
            showToast('所有任务已清空');
        }
    }

    /**
     * @description 保存任务到 localStorage 并重新渲染
     */
    function saveAndRenderTasks() {
        safeLocalStorage('set', STORAGE_KEYS.tasks, JSON.stringify(tasks));
        renderTasks();
    }

    /**
     * @description 从 localStorage 加载任务数据
     */
    function loadTasks() {
        const storedTasks = safeLocalStorage('get', STORAGE_KEYS.tasks);
        tasks = storedTasks ? JSON.parse(storedTasks) : [];
        renderTasks();
    }

    // --- 番茄钟模块 ---

    /**
     * @description 更新计时器显示
     */
    function updateTimerDisplay() {
        const minutes = Math.floor(timeLeft / 60).toString().padStart(2, '0');
        const seconds = (timeLeft % 60).toString().padStart(2, '0');
        timerDisplay.textContent = `${minutes}:${seconds}`;
        document.title = `${minutes}:${seconds} - ${isStudySession ? '专注中' : '休息中'}`;
    }

    /**
     * @description 切换计时器模式 (学习/休息)
     */
    function switchMode() {
        isStudySession = !isStudySession;
        timeLeft = isStudySession ? 25 * 60 : 5 * 60;
        
        timerModeDisplay.textContent = isStudySession ? '专注时间' : '休息时间';
        pomodoroCard.className = `card pomodoro-card ${isStudySession ? 'is-study' : 'is-break'}`;
        
        updateTimerDisplay();
        showToast(isStudySession ? '休息结束，开始新的专注吧！' : '专注完成，休息一下眼睛吧！');
        
        // 自动开始下一轮
        startTimer();
    }

    /**
     * @description 核心计时循环
     */
    function timerTick() {
        if (timeLeft > 0) {
            timeLeft--;
        } else {
            clearInterval(timerInterval);
            timerInterval = null;
            isRunning = false;
            
            // 播放声音
            alarmSound.play();

            if (isStudySession) {
                // 学习时间结束
                completedPomodoros++;
                saveStats();
                updateStatsDisplay();
            }
            
            // 自动切换到下个模式
            switchMode();
            return; // 立即返回，避免重复执行
        }
        updateTimerDisplay();
    }

    /**
     * @description 启动计时器
     */
    function startTimer() {
        if (isRunning) return;
        isRunning = true;
        startBtn.innerHTML = '<i class="fa-solid fa-pause"></i> 暂停';
        // 立即执行一次，避免延迟1秒才更新显示
        timerTick(); 
        timerInterval = setInterval(timerTick, 1000);
    }
    
    /**
     * @description 暂停计时器
     */
    function pauseTimer() {
        if (!isRunning) return;
        isRunning = false;
        clearInterval(timerInterval);
        timerInterval = null;
        startBtn.innerHTML = '<i class="fa-solid fa-play"></i> 继续';
    }

    /**
     * @description 重置当前计时器
     */
    function resetTimer() {
        if (confirm('确定要重置当前番茄钟吗？')) {
            clearInterval(timerInterval);
            timerInterval = null;
            isRunning = false;
            isStudySession = true; // 总是重置回学习模式
            timeLeft = 25 * 60;
            
            pomodoroCard.className = 'card pomodoro-card is-study';
            timerModeDisplay.textContent = '专注时间';
            startBtn.innerHTML = '<i class="fa-solid fa-play"></i> 开始';
            
            updateTimerDisplay();
            document.title = '学霸学习空间站';
        }
    }
    
    // --- 统计模块 ---
    
    /**
     * @description 更新统计数据显示
     */
    function updateStatsDisplay() {
        completedPomodorosDisplay.textContent = completedPomodoros;
        totalTimeDisplay.textContent = completedPomodoros * 25;
    }

    /**
     * @description 保存统计数据到 localStorage
     */
    function saveStats() {
        safeLocalStorage('set', STORAGE_KEYS.pomodoros, completedPomodoros.toString());
    }

    /**
     * @description 从 localStorage 加载统计数据
     */
    function loadStats() {
        const storedPomodoros = safeLocalStorage('get', STORAGE_KEYS.pomodoros);
        completedPomodoros = storedPomodoros ? parseInt(storedPomodoros, 10) : 0;
        updateStatsDisplay();
    }

    // --- 事件监听器绑定 ---
    addTaskBtn.addEventListener('click', addTask);
    taskInput.addEventListener('keypress', e => e.key === 'Enter' && addTask());
    taskList.addEventListener('click', handleTaskListClick);
    clearAllBtn.addEventListener('click', clearAllTasks);

    startBtn.addEventListener('click', () => isRunning ? pauseTimer() : startTimer());
    resetBtn.addEventListener('click', resetTimer);
    
    // --- 初始化加载 ---
    function initialize() {
        loadTasks();
        loadStats();
        updateTimerDisplay(); // 初始化番茄钟显示
        pomodoroCard.classList.add('is-study'); // 默认是学习模式样式
        document.title = '学霸学习空间站';
    }

    initialize();
});

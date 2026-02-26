// Импорт функций для работы с localStorage/sessionStorage
import { loadTasks, saveTasks, loadFilter, saveFilter } from "./storage"

// Импорт функций для управления задачами (CRUD операции)
import {
    initializeTasks,  // Инициализация задач при загрузке
    getTasks,         // Получение всех задач
    addTask,          // Добавление новой задачи
    toggleTask,       // Переключение статуса выполнения
    deleteTask,       // Удаление задачи
    clearCompleted,   // Очистка выполненных задач
    getFilteredTasks  // Получение отфильтрованных задач
} from "./tasks.js"

// Импорт функций для работы с сервером (API)
import {
    fetchSampleTasks,    // Загрузка примеров задач с сервера
    createTaskOnServer,  // Создание задачи на сервере
    updateTaskOnServer,  // Обновление задачи на сервере
    deleteTaskOnServer,  // Удаление задачи с сервера
} from "./api.js"

// Текущий фильтр (all, active, completed) - загружаем из sessionStorage
let currentFilter = loadFilter()

// Получаем ссылки на DOM-элементы для взаимодействия
const taskForm = document.getElementById("taskForm")           // Форма добавления задачи
const taskInput = document.getElementById("taskInput")         // Поле ввода текста задачи
const taskList = document.getElementById("taskList")           // Контейнер для списка задач
const filtersContainer = document.getElementById("filters")    // Контейнер с кнопками фильтров
const stats = document.getElementById("stats")                 // Элемент для отображения статистики
const loadSamplesBtn = document.getElementById("loadSamples")  // Кнопка загрузки примеров
const clearCompletedBtn = document.getElementById("clearCompleted") // Кнопка очистки выполненных


// Загружаем сохраненные задачи из localStorage и инициализируем состояние
initializeTasks(loadTasks())
// Отображаем задачи на странице
renderTasks()

//Обработчик изменения чекбокса (выполнение задачи)
taskList.addEventListener("change", e => {
    // Проверяем, что клик был именно по чекбоксу
    if (e.target.type !== "checkbox") return
    
    // Находим родительский элемент <li> (контейнер задачи)
    const li = e.target.closest("li")
    if (!li) return
    
    // Получаем ID задачи из data-атрибута
    const id = li.dataset.id

    // Переключаем статус выполнения задачи
    toggleTask(id)
    
    // Получаем обновленную задачу
    const task = getTasks().find(t => t.id === id)
    
    // Если задача существует и не является серверной (не начинается с "server-"), обновляем ее на сервере
    if (task && !id.startsWith("server-"))
        updateTaskOnServer(id, task.completed).catch(() => {})

    // Сохраняем изменения и обновляем отображение
    saveAndRender()
})

// Обработчик клика по кнопке удаления
taskList.addEventListener("click", e => {
    // Проверяем, что клик был по кнопке удаления или ее иконке
    if (!e.target.closest(".delete-btn")) return
    
    // Находим родительский элемент <li>
    const li = e.target.closest("li")
    if (!li) return
    
    // Получаем ID задачи
    const id = li.dataset.id

    // Удаляем задачу из локального состояния
    deleteTask(id)
    
    // Если задача не серверная, удаляем ее с сервера
    if (!id.startsWith("server-")) {
        deleteTaskOnServer(id).catch(() => {})
    }
    
    // Сохраняем изменения и обновляем отображение
    saveAndRender()
})

// Обработчик отправки формы (добавление новой задачи)
taskForm.addEventListener("submit", async (e) => {
    e.preventDefault() // Отменяем стандартную отправку формы
    
    // Получаем текст задачи и удаляем лишние пробелы
    const text = taskInput.value.trim()
    if (!text) return // Если текст пустой, ничего не делаем

    // Получаем выбранный приоритет
    const priority = document.getElementById("prioritySelect").value

    // Добавляем задачу в локальное состояние
    const task = addTask(text, priority)

    // Пытаемся сохранить задачу на сервере
    try {
        const serverTask = await createTaskOnServer(text)
        // Если успешно, обновляем ID задачи на серверный
        task.id = `server-${serverTask.id}`
    } catch (err) {
        // Если ошибка, просто логируем, но задача уже сохранена локально
        console.warn("Не удалось сохранить на сервере", err)
    }

    // Очищаем форму
    taskInput.value = ""
    document.getElementById("prioritySelect").value = "medium"

    // Сохраняем изменения и обновляем отображение
    saveAndRender()
})

// --- Обработчик клика по фильтрам ---
filtersContainer.addEventListener("click", (e) => {
    // Проверяем, что клик был по кнопке с data-filter
    if (!e.target.dataset.filter) return
    
    // Обновляем текущий фильтр
    currentFilter = e.target.dataset.filter
    // Сохраняем фильтр в sessionStorage
    saveFilter(currentFilter)

    // Обновляем активный класс у кнопок фильтрации
    document.querySelectorAll(".filter-btn").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.filter === currentFilter)
    })
    
    // Перерисовываем задачи с учетом нового фильтра
    renderTasks()
})

// Обработчик загрузки примеров задач с сервера
loadSamplesBtn.addEventListener("click", async () => {
    // Блокируем кнопку и показываем спиннер загрузки
    loadSamplesBtn.disabled = true
    loadSamplesBtn.innerHTML = `<i class="fas fa-spinner fa-spin"></i> Загрузка...`

    try {
        // Загружаем примеры задач с сервера
        const data = await fetchSampleTasks()

        // Получаем текущие задачи и создаем Set с существующими текстами
        const currentTasks = getTasks()
        const existingTexts = new Set(
            currentTasks.map((t) => t.text.toLowerCase().trim()),
        )

        let addedCount = 0

        // Обрабатываем каждую задачу с сервера
        data.forEach((item) => {
            const norm = item.title.toLowerCase().trim()
            // Если задача не дублируется, добавляем ее
            if (!existingTexts.has(norm)) {
                const task = addTask(item.title, "medium")
                task.completed = item.completed
                task.id = `server-${item.id}` // Помечаем как серверную
                existingTexts.add(norm)
                addedCount++
            }
        })

        // Показываем результат пользователю
        if (addedCount === 0) {
            alert("Все задачи уже загружены – дубликаты пропущены")
        } else {
            alert(`Добавлено ${addedCount} новых задач`)
        }

        // Сохраняем изменения и обновляем отображение
        saveAndRender()
    } catch (err) {
        // Обработка ошибки загрузки
        alert("Ошибка загрузки: " + err.message)
    } finally {
        // Разблокируем кнопку и восстанавливаем текст
        loadSamplesBtn.disabled = false
        loadSamplesBtn.innerHTML = `<i class="fas fa-cloud-download-alt"></i> Загрузить с сервера`
    }
})

//Обработчик очистки выполненных задач
clearCompletedBtn.addEventListener("click", () => {
    // Запрашиваем подтверждение у пользователя
    if (confirm("Очистить выполненные?")) {
        // Очищаем выполненные задачи
        clearCompleted()
        // Сохраняем изменения и обновляем отображение
        saveAndRender()
    }
})


//Сохраняет задачи в localStorage и обновляет отображение
function saveAndRender() {
    saveTasks(getTasks())
    renderTasks()
}


 //Отображает задачи на странице с учетом текущего фильтра
function renderTasks() {
    // Получаем отфильтрованные задачи
    const filteredTasks = getFilteredTasks(currentFilter)
    
    // Очищаем контейнер со списком задач
    taskList.innerHTML = ""

    // Объект с классами для цветов приоритетов
    const priorityColors = {
        high: "bg-red-600",
        medium: "bg-amber-500",
        low: "bg-emerald-600"
    }

    // Создаем элементы для каждой задачи
    filteredTasks.forEach((task) => {
        const li = document.createElement("li")
        li.dataset.id = task.id
        li.className = `group flex rounded-2xl overflow-hidden bg-zinc-800 hover:bg-zinc-700 border border-zinc-700/50 transition-all cursor-pointer`

        // Определяем класс для полоски приоритета
        const priorityClass = priorityColors[task.priority] || "bg-zinc-600"

        // Формируем HTML структуру задачи
        li.innerHTML = `
            <div class="w-2 flex shrink-0 ${priorityClass}"></div>
            <div class="flex-1 flex items-center gap-4 px-5 py-5">
                <input type="checkbox" class="w-6 h-6 accent-emerald-500 cursor-pointer" ${task.completed ? "checked" : ""} />
            </div>
            <div class="flex-1">
                <span class="task-text text-lg ${task.completed ? "task-completed" : ""}">${task.text}</span>
            </div>
            <button class="delete-btn text-red-400 hover:text-red-500 opacity-0 group-hover:opacity-100 transition pointer-events-auto mr-4">
                <i class="fas fa-trash text-xl"></i>
            </button>
        `

        // Обработчик двойного клика для редактирования приоритета
        li.addEventListener("dblclick", (e) => {
            // Игнорируем двойной клик по чекбоксу или кнопке удаления
            if (e.target.type === "checkbox" || e.target.closest(".delete-btn")) {
                return
            }
            // Запускаем редактирование приоритета
            startPriorityEdit(task, li, li.querySelector(".task-text"))
        })

        // Добавляем задачу в список
        taskList.appendChild(li)
    })

    // Обновляем статистику
    const all = getTasks()
    const done = all.filter((t) => t.completed).length
    stats.textContent = `${all.length} задач • ${done} выполнено`
}

/**
 * Редактирование приоритета задачи через выпадающий список
 * @param {Object} task - объект задачи
 * @param {HTMLElement} li - элемент списка задачи
 * @param {HTMLElement} taskTextElement - элемент с текстом задачи
 */
function startPriorityEdit(task, li, taskTextElement) {
    const wrapper = taskTextElement.parentElement

    // Создаем выпадающий список для выбора приоритета
    const select = document.createElement("select")
    select.className = "ml-3 bg-zinc-800 border border-zinc-600 rounded px-3 py-1.5 text-base text-zinc-100 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30 min-w-[110px] shadow-sm"

    // Добавляем опции (low, medium, high)
    ["low", "medium", "high"].forEach((p) => {
        const opt = document.createElement("option")
        opt.value = p
        opt.textContent = p.charAt(0).toUpperCase() + p.slice(1)
        if (p === task.priority) opt.selected = true
        select.appendChild(opt)
    })

    // Скрываем текст задачи и вставляем выпадающий список
    taskTextElement.style.display = "none"
    taskTextElement.insertAdjacentElement("afterend", select)

    // Устанавливаем фокус на список
    select.focus()

    //Сохраняет новый приоритет задачи
    const savePriority = () => {
        const newPriority = select.value
        if (newPriority !== task.priority) {
            // Если приоритет изменился, обновляем задачу
            task.priority = newPriority
            saveAndRender()
        } else {
            // Если не изменился, просто убираем список
            taskTextElement.style.display = ""
            select.remove()
        }
    }

    // Обработчики событий для выпадающего списка
    select.addEventListener("change", savePriority) // Сохраняем при изменении
    
    select.addEventListener("blur", () => {
        // При потере фокуса убираем список
        taskTextElement.style.display = ""
        select.remove()
    })

    select.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
            // Enter сохраняет изменения
            e.preventDefault()
            savePriority()
        }
        if (e.key === "Escape") {
            // Escape отменяет редактирование
            taskTextElement.style.display = ""
            select.remove()
        }
    })
}
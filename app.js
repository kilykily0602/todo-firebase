import { initializeApp } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-app.js";
import {
  getDatabase,
  ref,
  push,
  set,
  update,
  remove,
  onValue,
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyAZnpXEhRKBLnx_zujOJpNmInLNcyvKCZ8",
  authDomain: "giru-todo-backend.firebaseapp.com",
  projectId: "giru-todo-backend",
  storageBucket: "giru-todo-backend.firebasestorage.app",
  messagingSenderId: "558848045852",
  appId: "1:558848045852:web:0bfe15917fd53dc6a6c0d9",
  databaseURL: "https://giru-todo-backend-default-rtdb.firebaseio.com/",
};

const app = initializeApp(firebaseConfig);
const database = getDatabase(app);
const todosRef = ref(database, "todos");

const form = document.getElementById("todo-form");
const input = document.getElementById("todo-input");
const list = document.getElementById("todo-list");
const emptyState = document.getElementById("empty-state");
const countEl = document.getElementById("todo-count");
const filterButtons = document.querySelectorAll(".filter");
const editDialog = document.getElementById("edit-dialog");
const editForm = document.getElementById("edit-form");
const editInput = document.getElementById("edit-input");
const editCancel = document.getElementById("edit-cancel");
const editSave = document.getElementById("edit-save");

let todos = [];
let filter = "all";
let editingId = null;
let isLoading = true;
let isSavingEdit = false;

/** Firebase Realtime Database에서 할 일 목록을 가져와 화면에 반영합니다. */
function loadTodosFromFirebase() {
  isLoading = true;
  render();

  onValue(
    todosRef,
    (snapshot) => {
      const data = snapshot.val() ?? {};

      todos = Object.entries(data)
        .filter(([, todo]) => todo && typeof todo === "object")
        .map(([id, todo]) => ({
          id,
          text: todo.text ?? "",
          done: Boolean(todo.done),
          createdAt: todo.createdAt ?? 0,
        }))
        .sort((a, b) => b.createdAt - a.createdAt);

      isLoading = false;
      render();
    },
    (error) => {
      console.error("할 일 목록 불러오기 실패:", error);
      isLoading = false;
      todos = [];
      countEl.textContent = "불러오기 실패";
      emptyState.hidden = false;
      emptyState.innerHTML =
        "목록을 불러오지 못했어요.<br />Firebase 규칙을 확인해 주세요.";
    }
  );
}

loadTodosFromFirebase();

/** Firebase에 할 일 텍스트를 수정합니다. */
async function updateTodoText(id, text) {
  await update(ref(database, `todos/${id}`), { text });
}

/** Firebase에서 할 일을 삭제합니다. */
async function deleteTodo(id) {
  await remove(ref(database, `todos/${id}`));
}

/** Firebase에서 완료 상태를 변경합니다. */
async function updateTodoDone(id, done) {
  await update(ref(database, `todos/${id}`), { done });
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text) return;

  input.value = "";

  try {
    const newTodoRef = push(todosRef);
    await set(newTodoRef, {
      text,
      done: false,
      createdAt: Date.now(),
    });
  } catch (error) {
    console.error("추가 실패:", error);
    alert("할 일 추가에 실패했어요. Firebase 규칙을 확인해 주세요.");
  }

  input.focus();
});

filterButtons.forEach((button) => {
  button.addEventListener("click", () => {
    filter = button.dataset.filter;
    filterButtons.forEach((btn) => {
      const active = btn === button;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    render();
  });
});

list.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;

  const item = button.closest(".todo-item");
  const id = item?.dataset.id;
  if (!id) return;

  const action = button.dataset.action;

  if (action === "edit") {
    openEdit(id);
    return;
  }

  if (action === "delete") {
    try {
      await deleteTodo(id);
    } catch (error) {
      console.error("삭제 실패:", error);
      alert("할 일 삭제에 실패했어요. Firebase 규칙을 확인해 주세요.");
    }
  }
});

list.addEventListener("change", async (event) => {
  const checkbox = event.target.closest(".check");
  if (!checkbox) return;

  const item = checkbox.closest(".todo-item");
  const id = item?.dataset.id;
  if (!id) return;

  try {
    await updateTodoDone(id, checkbox.checked);
  } catch (error) {
    console.error("완료 상태 변경 실패:", error);
    alert("완료 상태 변경에 실패했어요.");
    checkbox.checked = !checkbox.checked;
  }
});

editForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (isSavingEdit) return;

  const text = editInput.value.trim();
  if (!text || !editingId) return;

  isSavingEdit = true;
  editSave.disabled = true;
  editCancel.disabled = true;
  editSave.textContent = "저장 중…";

  try {
    await updateTodoText(editingId, text);
    showListMode();
  } catch (error) {
    console.error("수정 실패:", error);
    alert("할 일 수정에 실패했어요. Firebase 규칙을 확인해 주세요.");
  } finally {
    isSavingEdit = false;
    editSave.disabled = false;
    editCancel.disabled = false;
    editSave.textContent = "저장";
  }
});

editCancel.addEventListener("click", () => {
  if (isSavingEdit) return;
  showListMode();
});

editDialog.addEventListener("cancel", (event) => {
  if (isSavingEdit) {
    event.preventDefault();
  }
});

editDialog.addEventListener("close", () => {
  editingId = null;
  editInput.value = "";
});

function openEdit(id) {
  const todo = todos.find((entry) => entry.id === id);
  if (!todo) return;

  editingId = id;
  editInput.value = todo.text;
  editDialog.showModal();
  editInput.focus();
  editInput.select();
}

/** 수정 다이얼로그를 닫고 할 일 목록 화면으로 돌아갑니다. */
function showListMode() {
  if (editDialog.open) {
    editDialog.close();
  }
  editingId = null;
  editInput.value = "";
}

function filteredTodos() {
  if (filter === "active") return todos.filter((todo) => !todo.done);
  if (filter === "done") return todos.filter((todo) => todo.done);
  return todos;
}

function render() {
  const visible = filteredTodos();
  list.innerHTML = "";

  if (isLoading) {
    emptyState.hidden = false;
    emptyState.textContent = "목록을 불러오는 중…";
    countEl.textContent = "";
    return;
  }

  visible.forEach((todo) => {
    list.appendChild(createItem(todo));
  });

  emptyState.hidden = visible.length > 0;
  emptyState.innerHTML =
    "아직 할 일이 없어요.<br />위에 적어 추가해 보세요.";

  const remaining = todos.filter((todo) => !todo.done).length;
  countEl.textContent =
    todos.length === 0
      ? ""
      : remaining === 0
        ? "모두 완료"
        : `${remaining}개 남음`;
}

function createItem(todo) {
  const li = document.createElement("li");
  li.className = `todo-item${todo.done ? " is-done" : ""}`;
  li.dataset.id = todo.id;

  li.innerHTML = `
    <input
      class="check"
      type="checkbox"
      ${todo.done ? "checked" : ""}
      aria-label="완료 표시"
    />
    <p class="todo-text"></p>
    <div class="actions">
      <button type="button" class="icon-btn" data-action="edit" aria-label="수정">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
        </svg>
      </button>
      <button type="button" class="icon-btn delete" data-action="delete" aria-label="삭제">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 6h18" />
          <path d="M8 6V4h8v2" />
          <path d="M19 6l-1 14H6L5 6" />
          <path d="M10 11v6M14 11v6" />
        </svg>
      </button>
    </div>
  `;

  li.querySelector(".todo-text").textContent = todo.text;
  return li;
}

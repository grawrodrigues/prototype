import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { supabaseKey, supabaseUrl } from "./supabase-config.js";

const NAME_LIMIT = 60;
const SYSTEM_NAMES = [
  "Acontecer um erro",
  "Identificar irritabilidade",
  "Contato encerrar a conversa",
  "Solicitar atendimento humano",
];
const supabase = createClient(supabaseUrl, supabaseKey);
const conditions = [];

const body = document.querySelector("#conditions");
const empty = document.querySelector("#empty");
const emptyState = document.querySelector("#empty-state");
const tableWrap = document.querySelector("#table-wrap");
const searchForm = document.querySelector("#search-form");
const headerCreate = document.querySelector("#create-condition");
const search = document.querySelector("#search");
const menu = document.querySelector("#row-menu");
const flowsDrawer = document.querySelector("#drawer-flows");
const createDrawer = document.querySelector("#drawer-create");
const flowsIntro = document.querySelector("#flows-intro");
const flowList = document.querySelector("#flow-list");
const flowsEmptyState = document.querySelector("#flows-empty-state");
const flowsEmptyText = document.querySelector("#flows-empty-text");
const goFlowsButton = document.querySelector("#go-flows");
const createTitle = document.querySelector("#create-title");
const deleteText = document.querySelector("#delete-text");
const nameInput = document.querySelector("#condition-name");
const descriptionInput = document.querySelector("#condition-description");
const counter = document.querySelector("#name-counter");
const nameError = document.querySelector("#name-error");
const nameShell = nameInput.closest(".input-shell");
const saveButton = document.querySelector("#save-condition");
const saveError = document.querySelector("#save-error");
const form = document.querySelector("#condition-form");
const overlay = document.querySelector("#overlay");
const deleteDialog = document.querySelector("#delete-dialog");

let query = "";
let menuConditionId = null;
let menuTrigger = null;
let drawerTrigger = null;
let editingId = null;
let flowsConditionId = null;
let deleteConditionId = null;
let deleteTrigger = null;
let saving = false;
let loaded = false;
let loadFailed = false;

function formatTimestamp(value) {
  const date = value instanceof Date ? value : new Date(value);
  const pad = (part) => String(part).padStart(2, "0");
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} às ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function mapCondition(row) {
  return {
    id: row.id,
    name: row.nome,
    description: row.descricao,
    updated: formatTimestamp(row.atualizado_em),
    editor: row.editado_por,
    flows: row.fluxos ?? [],
  };
}

function showSaveError(message) {
  saveError.textContent = message;
  saveError.hidden = !message;
}

async function loadConditions() {
  const { data, error } = await supabase
    .from("condicoes_de_saida")
    .select("id, nome, descricao, editado_por, atualizado_em, fluxos")
    .order("atualizado_em", { ascending: false });

  loaded = true;

  if (error) {
    loadFailed = true;
    conditions.splice(0, conditions.length);
    empty.textContent = "Não foi possível carregar as condições.";
    render();
    return;
  }

  loadFailed = false;
  empty.textContent = "Nenhuma condição encontrada.";
  conditions.splice(0, conditions.length, ...data.map(mapCondition));
  render();
}

function visibleConditions() {
  const term = query.trim().toLowerCase();
  if (!term) return conditions;
  return conditions.filter((condition) => condition.name.toLowerCase().includes(term));
}

function render() {
  const rows = visibleConditions();
  body.replaceChildren();

  rows.forEach((condition) => {
    const row = document.createElement("tr");
    row.dataset.id = condition.id;
    row.innerHTML = `
      <td>
        <div class="condition-copy">
          <strong></strong>
          <span></span>
        </div>
      </td>
      <td></td>
      <td></td>
      <td>
        <button class="icon-btn" type="button" data-action="edit" aria-label="Editar condição">
          <img src="assets/pen.svg" width="24" height="24" alt="" />
        </button>
      </td>
      <td>
        <button class="icon-btn" type="button" data-action="menu" aria-haspopup="menu" aria-expanded="false" aria-label="Mais ações">
          <img src="assets/kebab.svg" width="24" height="24" alt="" />
        </button>
      </td>
    `;
    row.querySelector("strong").textContent = condition.name;
    row.querySelector(".condition-copy span").textContent = condition.description;
    row.children[1].textContent = condition.updated;
    row.children[2].textContent = condition.editor;
    body.append(row);
  });

  // Empty state: só quando o carregamento terminou e não existe nenhuma condição.
  // Busca sem resultado e erro de carregamento mantêm a mensagem curta.
  const noConditions = loaded && !loadFailed && conditions.length === 0;
  emptyState.hidden = !noConditions;
  tableWrap.hidden = noConditions || !loaded;
  searchForm.hidden = noConditions || !loaded;
  headerCreate.hidden = noConditions;

  empty.hidden = rows.length > 0;
  const table = body.closest("table");
  table.hidden = rows.length === 0;

  if (menuTrigger && !menu.hidden) {
    const stillThere = body.querySelector(`[data-action="menu"][aria-expanded="true"]`);
    if (!stillThere) closeMenu();
  }
}

function openMenu(trigger, conditionId) {
  closeMenu();
  menuConditionId = conditionId;
  menuTrigger = trigger;
  trigger.setAttribute("aria-expanded", "true");
  menu.hidden = false;
  const triggerRect = trigger.getBoundingClientRect();
  const menuRect = menu.getBoundingClientRect();
  let top = triggerRect.bottom + 4;
  if (top + menuRect.height > window.innerHeight - 8) {
    top = Math.max(8, triggerRect.top - menuRect.height - 4);
  }
  menu.style.top = `${top}px`;
  menu.style.left = `${Math.max(8, triggerRect.right - menuRect.width)}px`;
  menu.querySelector("[data-menu='flows']").focus();
}

function closeMenu() {
  menu.hidden = true;
  if (menuTrigger) menuTrigger.setAttribute("aria-expanded", "false");
  menuTrigger = null;
  menuConditionId = null;
}

function syncOverlay() {
  const drawerOpen = flowsDrawer.classList.contains("is-open") || createDrawer.classList.contains("is-open");
  const modalOpen = !deleteDialog.hidden;
  overlay.classList.toggle("is-visible", drawerOpen || modalOpen);
  overlay.classList.toggle("is-modal", modalOpen);
}

function openDrawer(drawer, trigger) {
  drawerTrigger = trigger || document.activeElement;
  drawer.classList.add("is-open");
  drawer.setAttribute("aria-hidden", "false");
  drawer.removeAttribute("inert");
  syncOverlay();
}

function closeDrawer(drawer) {
  drawer.classList.remove("is-open");
  drawer.setAttribute("aria-hidden", "true");
  drawer.setAttribute("inert", "");
  syncOverlay();
  if (drawerTrigger && document.contains(drawerTrigger)) drawerTrigger.focus();
  drawerTrigger = null;
}

function openDelete(condition, trigger) {
  deleteConditionId = condition.id;
  deleteTrigger = trigger;
  deleteText.textContent = condition.flows.length
    ? "Seus fluxos vinculados não são interrompidos. Ao excluir essa condição, a etapa sai do fluxo automaticamente e os agentes deixam de direcionar contatos por ela. Deseja seguir com a exclusão?"
    : "Tem certeza que gostaria de excluir?";
  deleteDialog.hidden = false;
  syncOverlay();
  deleteDialog.querySelector("[data-dialog-close]").focus();
}

function closeDelete() {
  deleteDialog.hidden = true;
  deleteConditionId = null;
  syncOverlay();
  if (deleteTrigger && document.contains(deleteTrigger)) deleteTrigger.focus();
  deleteTrigger = null;
}

function confirmDelete() {
  const conditionId = deleteConditionId;
  const index = conditions.findIndex((item) => item.id === conditionId);
  closeDelete();
  if (index < 0) return;
  conditions.splice(index, 1);
  if (editingId === conditionId) {
    editingId = null;
    closeDrawer(createDrawer);
  }
  if (flowsConditionId === conditionId) {
    flowsConditionId = null;
    closeDrawer(flowsDrawer);
  }
  render();
}

function openFlows(condition, trigger) {
  closeDrawer(createDrawer);

  // Sem fluxos vinculados: empty state com orientação para usar a condição.
  const hasFlows = condition.flows.length > 0;
  flowsIntro.hidden = !hasFlows;
  flowList.hidden = !hasFlows;
  flowsEmptyState.hidden = hasFlows;
  goFlowsButton.hidden = hasFlows;

  flowsEmptyText.replaceChildren();
  if (!hasFlows) {
    const emptyName = document.createElement("strong");
    const emptyAgent = document.createElement("strong");
    emptyName.textContent = condition.name;
    emptyAgent.textContent = "Criador de Agentes";
    flowsEmptyText.append(
      "A condição ",
      emptyName,
      " está pronta para rodar. É só abrir seus fluxos, usar o ",
      emptyAgent,
      " e selecionar essa opção."
    );
  }

  flowsIntro.replaceChildren();
  const lead = document.createElement("span");
  const name = document.createElement("strong");
  const tail = document.createElement("span");
  lead.textContent = "A condição ";
  name.textContent = condition.name;
  tail.textContent = " está sendo usada atualmente nas seguintes automações de conversas:";
  flowsIntro.append(lead, name, tail);

  flowList.replaceChildren();
  condition.flows.forEach((flowName) => {
    const item = document.createElement("li");
    const label = document.createElement("span");
    label.textContent = flowName;
    const button = document.createElement("button");
    button.className = "icon-btn";
    button.type = "button";
    button.setAttribute("aria-label", `Editar fluxo ${flowName}`);
    button.innerHTML = '<img src="assets/pen.svg" width="24" height="24" alt="" />';
    item.append(label, button);
    flowList.append(item);
  });

  flowsConditionId = condition.id;
  openDrawer(flowsDrawer, trigger);
  flowsDrawer.querySelector("[data-close]").focus();
}

function normalizeName(value) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function nameValidationMessage(value) {
  const normalized = normalizeName(value);
  if (!normalized) return "";
  if (SYSTEM_NAMES.some((name) => normalizeName(name) === normalized)) {
    return "Esse nome é um padrão do sistema. Escolha outro nome.";
  }
  const duplicate = conditions.some(
    (condition) => condition.id !== editingId && normalizeName(condition.name) === normalized
  );
  if (duplicate) return "Já existe uma condição com esse nome. Escolha outro nome.";
  return "";
}

function updateNameValidation() {
  const message = nameValidationMessage(nameInput.value);
  nameError.textContent = message;
  nameError.hidden = !message;
  nameShell.classList.toggle("is-invalid", Boolean(message));
  nameInput.setAttribute("aria-invalid", message ? "true" : "false");
  if (message) nameInput.setAttribute("aria-describedby", "name-error");
  else nameInput.removeAttribute("aria-describedby");
  return !message;
}

function updateSaveState() {
  const ready =
    nameInput.value.trim().length > 0 &&
    descriptionInput.value.trim().length > 0 &&
    !nameValidationMessage(nameInput.value);
  saveButton.disabled = !ready || saving;
}

function updateCounter() {
  counter.textContent = String(NAME_LIMIT - nameInput.value.length);
}

function openCreate(condition, trigger) {
  flowsConditionId = null;
  closeDrawer(flowsDrawer);
  showSaveError("");
  editingId = condition ? condition.id : null;
  createTitle.textContent = editingId ? "Editar condição" : "Criar condição";
  nameInput.value = condition ? condition.name : "";
  descriptionInput.value = condition ? condition.description : "";
  updateCounter();
  updateNameValidation();
  updateSaveState();
  openDrawer(createDrawer, trigger);
  nameInput.focus();
}

body.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const row = button.closest("tr");
  const condition = conditions.find((item) => item.id === row.dataset.id);
  if (!condition) return;

  if (button.dataset.action === "menu") {
    if (button.getAttribute("aria-expanded") === "true") closeMenu();
    else openMenu(button, condition.id);
    return;
  }

  if (button.dataset.action === "edit") {
    closeMenu();
    openCreate(condition, button);
  }
});

menu.addEventListener("click", (event) => {
  const action = event.target.closest("[data-menu]");
  if (!action) return;
  const condition = conditions.find((item) => item.id === menuConditionId);
  const trigger = menuTrigger;
  closeMenu();
  if (!condition) return;

  if (action.dataset.menu === "flows") {
    openFlows(condition, trigger);
    return;
  }

  openDelete(condition, trigger);
});

// Protótipo: "Ir para fluxos" ainda não leva a uma tela; por enquanto fecha a drawer.
goFlowsButton.addEventListener("click", () => {
  flowsConditionId = null;
  closeDrawer(flowsDrawer);
});

[headerCreate, document.querySelector("#empty-create")].forEach((button) => {
  button.addEventListener("click", (event) => {
    closeMenu();
    openCreate(null, event.currentTarget);
  });
});

document.querySelectorAll("[data-close]").forEach((button) => {
  button.addEventListener("click", () => {
    closeDrawer(button.dataset.close === "flows" ? flowsDrawer : createDrawer);
    if (button.dataset.close === "create") editingId = null;
    else flowsConditionId = null;
  });
});

search.addEventListener("input", () => {
  query = search.value;
  closeMenu();
  render();
});

document.querySelector("#search-form").addEventListener("submit", (event) => {
  event.preventDefault();
  search.focus();
});

nameInput.addEventListener("input", () => {
  updateCounter();
  updateNameValidation();
  updateSaveState();
});

descriptionInput.addEventListener("input", updateSaveState);

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = nameInput.value.trim().replace(/\s+/g, " ");
  const description = descriptionInput.value.trim();
  if (!name || !description || saving || !updateNameValidation()) return;

  showSaveError("");

  if (editingId) {
    const condition = conditions.find((item) => item.id === editingId);
    if (condition) {
      condition.name = name;
      condition.description = description;
      condition.updated = formatTimestamp(new Date());
      condition.editor = "Cláudia";
    }
    editingId = null;
    closeDrawer(createDrawer);
    render();
    return;
  }

  saving = true;
  saveButton.disabled = true;
  const { data, error } = await supabase
    .from("condicoes_de_saida")
    .insert({ nome: name, descricao: description })
    .select("id, nome, descricao, editado_por, atualizado_em, fluxos")
    .single();
  saving = false;
  updateSaveState();

  if (error || !data) {
    showSaveError("Não foi possível salvar a condição. Tente de novo.");
    return;
  }

  conditions.unshift(mapCondition(data));
  editingId = null;
  closeDrawer(createDrawer);
  render();
});

document.addEventListener("click", (event) => {
  if (menu.hidden) return;
  if (menu.contains(event.target) || event.target.closest("[data-action='menu']")) return;
  closeMenu();
});

overlay.addEventListener("click", () => {
  if (!deleteDialog.hidden) {
    closeDelete();
    return;
  }
  if (createDrawer.classList.contains("is-open")) {
    editingId = null;
    closeDrawer(createDrawer);
    return;
  }
  if (flowsDrawer.classList.contains("is-open")) {
    flowsConditionId = null;
    closeDrawer(flowsDrawer);
  }
});

document.querySelectorAll("[data-dialog-close]").forEach((button) => {
  button.addEventListener("click", closeDelete);
});

document.querySelector("#confirm-delete").addEventListener("click", confirmDelete);

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (!deleteDialog.hidden) {
    closeDelete();
    return;
  }
  if (!menu.hidden) {
    const trigger = menuTrigger;
    closeMenu();
    trigger?.focus();
    return;
  }
  if (createDrawer.classList.contains("is-open")) {
    editingId = null;
    closeDrawer(createDrawer);
    return;
  }
  if (flowsDrawer.classList.contains("is-open")) {
    flowsConditionId = null;
    closeDrawer(flowsDrawer);
  }
});

window.addEventListener("resize", () => {
  if (!menu.hidden && menuTrigger) openMenu(menuTrigger, menuConditionId);
});

loadConditions();

// ---------- Config ----------
const DEFAULT_HOURS = [
    "6 AM", "7 AM", "8 AM", "9 AM", "10 AM", "11 AM",
    "12 PM", "1 PM", "2 PM", "3 PM", "4 PM", "5 PM",
    "6 PM", "7 PM", "8 PM", "9 PM", "10 PM", "11 PM"
  ];
  
  // ---------- Jalali helper ----------
  function toJalali(gy, gm, gd) {
    const g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
    let jy = (gy <= 1600) ? 0 : 979;
    gy -= (gy <= 1600) ? 621 : 1600;
    let gy2 = (gm > 2) ? (gy + 1) : gy;
    let days = (365 * gy) + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100)
             + Math.floor((gy2 + 399) / 400) - 80 + gd + g_d_m[gm - 1];
    jy += 33 * Math.floor(days / 12053);
    days %= 12053;
    jy += 4 * Math.floor(days / 1461);
    days %= 1461;
    if (days > 365) {
      jy += Math.floor((days - 1) / 365);
      days = (days - 1) % 365;
    }
    let jm = (days < 186) ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
    let jd = 1 + ((days < 186) ? (days % 31) : ((days - 186) % 30));
    return { jy, jm, jd };
  }
  
  // ---------- Storage ----------
  async function loadData() {
    return await chrome.storage.local.get(["schedule", "weekId", "hours"]);
  }
  
  async function saveData(schedule, weekId, hours) {
    await chrome.storage.local.set({ schedule, weekId, hours });
  }
  
  function getWeekId() {
    const now = new Date();
    const onejan = new Date(now.getFullYear(), 0, 1);
    const week = Math.ceil((((now - onejan) / 86400000) + onejan.getDay() + 1) / 7);
    return `${now.getFullYear()}-W${week}`;
  }
  
  // ---------- Note Modal ----------
  let currentNoteKey = null;
  let currentNoteBtn = null;
  
  const modal = document.getElementById("noteModal");
  const textarea = document.getElementById("noteTextarea");
  const modalTitle = document.getElementById("modalTitle");
  
  document.getElementById("cancelNote").addEventListener("click", closeModal);
  document.getElementById("saveNote").addEventListener("click", saveNote);
  
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeModal();
  });
  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeModal();
  });
  
  function openNoteModal(key, existingNote, btn) {
    currentNoteKey = key;
    currentNoteBtn = btn;
    textarea.value = existingNote || "";
    modalTitle.textContent = existingNote ? "Edit Note" : "Add Note";
    modal.classList.add("open");
    setTimeout(() => textarea.focus(), 30);
  }
  
  function closeModal() {
    modal.classList.remove("open");
    currentNoteKey = null;
    currentNoteBtn = null;
  }
  
  async function saveNote() {
    if (!currentNoteKey) return;
  
    const data = await loadData();
    const schedule = data.schedule || {};
    if (!schedule[currentNoteKey]) {
      schedule[currentNoteKey] = { text: "", note: "" };
    }
    schedule[currentNoteKey].note = textarea.value.trim();
  
    await saveData(schedule, data.weekId, data.hours);
  
    // Update button instantly
    if (currentNoteBtn) {
      if (schedule[currentNoteKey].note) {
        currentNoteBtn.classList.add("has-note");
        currentNoteBtn.textContent = "✎ note";
      } else {
        currentNoteBtn.classList.remove("has-note");
        currentNoteBtn.textContent = "+ note";
      }
    }
    closeModal();
  }
  
  // ---------- Main ----------
  async function init() {
    const today = new Date();
    const gy = today.getFullYear();
    const gm = today.getMonth() + 1;
    const gd = today.getDate();
    const { jy, jm, jd } = toJalali(gy, gm, gd);
  
    document.getElementById("dates").innerHTML =
      `${gy}/${String(gm).padStart(2,"0")}/${String(gd).padStart(2,"0")}  ·  ` +
      `${jy}/${String(jm).padStart(2,"0")}/${String(jd).padStart(2,"0")}`;
  
    // Sat = 0 ... Fri = 6
    const jsDay = today.getDay(); // 0 = Sunday
    const todayIndex = (jsDay + 1) % 7;
  
    let { schedule, weekId, hours } = await loadData();
    const currentWeek = getWeekId();
  
    // Reset on new week
    if (!schedule || weekId !== currentWeek) {
      hours = [...DEFAULT_HOURS];
      schedule = {};
      for (let h = 0; h < hours.length; h++) {
        for (let d = 0; d < 7; d++) {
          schedule[`${h}-${d}`] = { text: "", note: "" };
        }
      }
      await saveData(schedule, currentWeek, hours);
    }
  
    const tbody = document.getElementById("body");
    tbody.innerHTML = "";
  
    hours.forEach((hourLabel, hIdx) => {
      const tr = document.createElement("tr");
  
      // Hour cell
      const hourTd = document.createElement("td");
      hourTd.className = "hour-cell";
      hourTd.contentEditable = true;
      hourTd.textContent = hourLabel;
      hourTd.addEventListener("blur", async () => {
        hours[hIdx] = hourTd.textContent.trim() || hourLabel;
        await saveData(schedule, currentWeek, hours);
      });
      tr.appendChild(hourTd);
  
      // Day cells
      for (let d = 0; d < 7; d++) {
        const key = `${hIdx}-${d}`;
        const cellData = schedule[key] || { text: "", note: "" };
  
        const td = document.createElement("td");
        td.className = "task-cell";
        if (d === todayIndex) td.classList.add("today");
  
        const content = document.createElement("div");
        content.className = "task-content";
        content.contentEditable = false;
        content.textContent = cellData.text;
  
        // Note button
        const noteBtn = document.createElement("button");
        noteBtn.className = "note-btn";
        if (cellData.note) {
          noteBtn.classList.add("has-note");
          noteBtn.textContent = "✎ note";
        } else {
          noteBtn.textContent = "+ note";
        }
  
        // **** CRITICAL FIX: use mousedown instead of click ****
        noteBtn.addEventListener("mousedown", async (e) => {
          e.preventDefault();   // stops the blur
          e.stopPropagation();  // stops the cell click
  
          // Always load the freshest note
          const fresh = await loadData();
          const latestNote = (fresh.schedule && fresh.schedule[key])
            ? fresh.schedule[key].note
            : "";
  
          openNoteModal(key, latestNote, noteBtn);
        });
  
        td.appendChild(content);
        td.appendChild(noteBtn);
  
        // Enter edit mode
        td.addEventListener("click", () => {
          // Close any other open editors
          document.querySelectorAll(".task-cell.editing").forEach(c => {
            c.classList.remove("editing");
            const cont = c.querySelector(".task-content");
            if (cont) cont.contentEditable = false;
          });
  
          td.classList.add("editing");
          content.contentEditable = true;
          content.focus();
  
          // Save text when leaving the cell
          content.onblur = async (e) => {
            // Ignore blur if we clicked the note button
            if (e.relatedTarget === noteBtn) return;
  
            cellData.text = content.textContent.trim();
            schedule[key] = cellData;
            await saveData(schedule, currentWeek, hours);
  
            td.classList.remove("editing");
            content.contentEditable = false;
          };
        });
  
        tr.appendChild(td);
      }
  
      tbody.appendChild(tr);
    });
  }
  
  init();
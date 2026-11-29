const $ = id => document.getElementById(id);

let expCount = 0;
let eduCount = 0;

function escapeHTML(value) {
  return String(value || "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function val(id) {
  const el = $(id);
  return el ? el.value.trim() : "";
}

function addEntry(type, values = {}) {
  const isExp = type === "exp";
  const host = $(isExp ? "experienceList" : "educationList");

  if (!host) return;

  if (isExp) expCount++;
  else eduCount++;

  const fields = isExp
    ? [
        ["role", "Job title", "e.g. HR Executive"],
        ["company", "Company", "Company name"],
        ["dates", "Dates", "Jan 2023 – Present"],
        ["details", "Responsibilities / achievements", "Describe your work and results"]
      ]
    : [
        ["degree", "Degree / qualification", "e.g. B.Com"],
        ["school", "Institution", "College / University"],
        ["year", "Year", "2024"],
        ["eduDetails", "Additional details", "Optional"]
      ];

  const card = document.createElement("div");
  card.className = "repeat-card";

  card.innerHTML =
    '<button class="remove" type="button">Remove ×</button>' +
    '<div class="field-grid">' +
    fields.map(([key, label, placeholder]) => {
      const value = escapeHTML(values[key] || "");

      if (key === "details" || key === "eduDetails") {
        return `<label class="wide">${label}<textarea rows="2" data-key="${key}" placeholder="${placeholder}">${value}</textarea></label>`;
      }

      return `<label>${label}<input data-key="${key}" placeholder="${placeholder}" value="${value}"></label>`;
    }).join("") +
    "</div>";

  card.querySelector(".remove").addEventListener("click", () => {
    card.remove();
    render();
  });

  card.querySelectorAll("input, textarea").forEach(el => {
    el.addEventListener("input", render);
  });

  host.appendChild(card);
  render();
}

function entries(hostId) {
  const host = $(hostId);
  if (!host) return [];

  return [...host.querySelectorAll(".repeat-card")]
    .map(card => Object.fromEntries(
      [...card.querySelectorAll("[data-key]")]
        .map(el => [el.dataset.key, el.value.trim()])
    ))
    .filter(item => Object.values(item).some(Boolean));
}

function render() {
  if ($("pName")) $("pName").textContent = val("name") || "Your Name";
  if ($("pTitle")) $("pTitle").textContent = val("title") || "Professional Title";

  if ($("pContact")) {
    $("pContact").textContent =
      [val("email"), val("phone"), val("location")]
        .filter(Boolean).join(" · ") || "Email · Phone · Location";
  }

  if ($("pSummary")) {
    $("pSummary").textContent =
      val("summary") || "Add your professional summary.";
  }

  const exp = entries("experienceList");
  const edu = entries("educationList");

  if ($("pExperience")) {
    $("pExperience").innerHTML = exp.length
      ? exp.map(x => `
        <div class="entry">
          <strong>${escapeHTML(x.role)} ${x.company ? "| " + escapeHTML(x.company) : ""}</strong>
          <div class="meta">${escapeHTML(x.dates)}</div>
          <p>${escapeHTML(x.details)}</p>
        </div>`).join("")
      : "<p>Add your work experience here.</p>";
  }

  if ($("pEducation")) {
    $("pEducation").innerHTML = edu.length
      ? edu.map(x => `
        <div class="entry">
          <strong>${escapeHTML(x.degree)} ${x.school ? "| " + escapeHTML(x.school) : ""}</strong>
          <div class="meta">${escapeHTML(x.year)}</div>
          <p>${escapeHTML(x.eduDetails)}</p>
        </div>`).join("")
      : "<p>Add your education details here.</p>";
  }

  if ($("pSkills")) {
    $("pSkills").textContent = val("skills") || "Add your skills here.";
  }

  if ($("pExtras")) $("pExtras").textContent = val("extras");

  if ($("extraSection")) {
    $("extraSection").style.display = val("extras") ? "block" : "none";
  }
}

document.addEventListener("DOMContentLoaded", () => {

  ["name", "title", "email", "phone", "location", "summary", "skills", "extras"]
    .forEach(id => {
      if ($(id)) $(id).addEventListener("input", render);
    });

  if ($("addExperience")) {
    $("addExperience").addEventListener("click", () => addEntry("exp"));
  }

  if ($("addEducation")) {
    $("addEducation").addEventListener("click", () => addEntry("edu"));
  }

  document.querySelectorAll(".template").forEach(button => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".template").forEach(b => b.classList.remove("active"));
      button.classList.add("active");
      $("resume").classList.toggle("modern", button.dataset.template === "modern");
    });
  });

  if ($("download")) {
    $("download").addEventListener("click", () => {
      alert("Paid downloads are not activated yet. Secure payment integration is required.");
    });
  }

  if ($("reset")) {
    $("reset").addEventListener("click", () => {
      const defaults = {
        name: "Your Name",
        title: "Your Professional Title",
        summary: "Motivated professional with a strong foundation in communication, problem-solving and teamwork.",
        skills: "Communication, Problem Solving, Teamwork, MS Excel"
      };

      ["name", "title", "email", "phone", "location", "summary", "skills", "extras"]
        .forEach(id => {
          if ($(id)) $(id).value = defaults[id] || "";
        });

      $("experienceList").innerHTML = "";
      $("educationList").innerHTML = "";
      render();
    });
  }

  if ($("year")) {
    $("year").textContent = new Date().getFullYear();
  }

  addEntry("exp", {
    role: "Your Job Title",
    company: "Company Name",
    dates: "Jan 2023 – Present",
    details: "Add your key responsibilities and achievements."
  });

  addEntry("edu", {
    degree: "Your Qualification",
    school: "College / University",
    year: "2022"
  });

  render();
});

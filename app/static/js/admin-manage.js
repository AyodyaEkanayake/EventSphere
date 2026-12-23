"use strict";
(() => {
const token = sessionStorage.getItem("eventsphere_access_token");
if (!token) return;
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const when = d => new Date(d).toLocaleString();
const box = document.createElement("section");
box.className = "dashboard-section";
box.innerHTML = `<h2>Manage</h2><nav></nav><p id="mmsg" role="status"></p><div id="mview"></div>`;
document.querySelector("#dashboardSection main").prepend(box);
const $ = s => box.querySelector(s), say = t => $("#mmsg").textContent = t;

async function api(url, body, method = "GET") {
  const r = await fetch(url, {method, headers: {Authorization: `Bearer ${token}`, "Content-Type": "application/json"}, body: body && JSON.stringify(body)});
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(typeof d.detail === "string" ? d.detail : d.detail?.map(x => `${x.loc.at(-1)}: ${x.msg}`).join(", ") || "Request failed.");
  return d;
}
const run = async f => { say(""); try { await f(); } catch (e) { say(e.message); } };
const field = (label, name, type = "text", extra = "") => `<label>${label}<input name="${name}" type="${type}" ${extra} required></label>`;
const options = list => list.map(x => `<option value="${x.id}">${esc(x.name || x.title)}</option>`).join("");
const data = f => Object.fromEntries(new FormData(f));
const submit = (sel, fn, tab) => $(sel).onsubmit = e => { e.preventDefault(); run(async () => { await fn(data(e.target)); await show(tab); say("Saved."); }); };
const buttons = fn => box.querySelectorAll("[data-act]").forEach(b => b.onclick = () => run(() => fn(b.dataset.act, +b.dataset.id)));

const views = {
  async Venues() {
    const venues = await api("/venues/");
    $("#mview").innerHTML = `<form id="f"><input type="hidden" name="id">${field("Name", "name")}${field("Location", "location")}${field("Capacity", "capacity", "number", 'min="1"')}${field("Hourly hire rate (Rs.)", "hourly_hire_rate", "number", 'min="0" step="any"')}<label>Description<textarea name="description"></textarea></label><label>Image link<input name="image_url"></label><label><input type="checkbox" name="private_hire_available" style="width:auto" checked> Open for private hire</label><br><button>Save venue</button></form>` +
      venues.map(v => `<p>${esc(v.name)}, capacity ${v.capacity} <button data-act="edit" data-id="${v.id}">Edit</button></p>`).join("");
    submit("#f", async d => {
      const id = d.id; delete d.id;
      d.private_hire_available = "private_hire_available" in d;
      d.capacity = +d.capacity; d.hourly_hire_rate = +d.hourly_hire_rate;
      await api(id ? `/venues/${id}` : "/venues/", d, id ? "PUT" : "POST");
    }, "Venues");
    buttons((_, id) => {
      const v = venues.find(x => x.id === id), f = $("#f");
      for (const [k, val] of Object.entries(v)) if (f.elements[k]) f.elements[k][k === "private_hire_available" ? "checked" : "value"] = val ?? "";
      f.scrollIntoView();
    });
  },
  async Events() {
    const [venues, events] = await Promise.all([api("/venues/"), api("/events/")]);
    $("#mview").innerHTML = `<h3>New event (saved as draft)</h3><form id="f">${field("Title", "title")}${field("Category", "category")}<label>Venue<select name="venue_id">${options(venues)}</select></label>${field("Start", "start_time", "datetime-local")}${field("End", "end_time", "datetime-local")}<label>Description<textarea name="description" required minlength="5"></textarea></label><button>Create event</button></form>
      <h3>Add a ticket category</h3><form id="c"><label>Event<select name="event_id">${options(events)}</select></label>${field("Name", "name")}${field("Price (Rs.)", "price", "number", 'min="0" step="any"')}${field("Quantity", "total_quantity", "number", 'min="1"')}<button>Add category</button></form>` +
      events.map(e => `<p>${esc(e.title)}, ${when(e.start_time)} (${esc(e.status)}) ${e.status === "draft" ? `<button data-act="publish" data-id="${e.id}">Publish</button>` : ""} ${e.status !== "cancelled" ? `<button data-act="cancel" data-id="${e.id}">Cancel event</button>` : ""}</p>`).join("");
    submit("#f", d => api("/events/", {...d, venue_id: +d.venue_id}, "POST"), "Events");
    submit("#c", d => api(`/tickets/events/${d.event_id}/categories`, {name: d.name, price: +d.price, total_quantity: +d.total_quantity}, "POST"), "Events");
    buttons(async (act, id) => { await api(`/events/${id}/${act}`, null, "PATCH"); await show("Events"); say("Event updated."); });
  },
  async "Hire requests"() {
    const list = await api("/hire/");
    $("#mview").innerHTML = list.map(r => `<p>${esc(r.purpose)}, ${when(r.start_time)}, ${r.guest_count} guests (${esc(r.status)}) ${r.status === "pending" ? `<button data-act="approved" data-id="${r.id}">Approve</button> <button data-act="rejected" data-id="${r.id}">Reject</button>` : ""}</p>`).join("") || "No hire requests yet.";
    buttons(async (status, id) => { await api(`/hire/${id}/review`, {status}, "PATCH"); await show("Hire requests"); say(`Request ${status}.`); });
  }
};
function show(name) {
  box.querySelectorAll("nav button").forEach(b => b.setAttribute("aria-current", b.textContent === name));
  return views[name]();
}
for (const name of Object.keys(views)) {
  const b = document.createElement("button");
  b.textContent = name; b.onclick = () => run(() => show(name)); $("nav").append(b);
}
run(() => show("Events"));
})();

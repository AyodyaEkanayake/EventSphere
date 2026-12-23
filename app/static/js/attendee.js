"use strict";
const token=sessionStorage.getItem("eventsphere_access_token"), $=s=>document.querySelector(s);
if(!token) location.href="/login";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`), when=d=>new Date(d).toLocaleString();
const say=t=>$("#msg").textContent=t;
async function api(url,body,method){
  const r=await fetch(url,{method:method||(body?"POST":"GET"),headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:body&&JSON.stringify(body)});
  if(r.status===401) logoutEventSphere();
  const d=await r.json().catch(()=>({}));
  if(!r.ok) throw Error(typeof d.detail==="string"?d.detail:"Check the details and try again.");
  return d;
}
const card=(h,c="")=>`<article class="card ${c}">${h}</article>`;
const views={
 async Events(){
  const ev=(await api("/events/")).filter(e=>e.status==="published");
  $("#view").innerHTML=`<input id="q" placeholder="Search by title or category">`+ev.map(e=>card(`<h3>${esc(e.title)}</h3><p>${esc(e.category)}, ${when(e.start_time)}</p><p>${esc(e.description)}</p><button data-id="${e.id}">See tickets</button><div></div>`)).join("")||"No events yet.";
  $("#q").oninput=x=>document.querySelectorAll("#view article").forEach(a=>a.hidden=!a.textContent.toLowerCase().includes(x.target.value.toLowerCase()));
  document.querySelectorAll("[data-id]").forEach(b=>b.onclick=()=>run(async()=>{
    const id=+b.dataset.id, cats=await api(`/tickets/events/${id}/categories`), box=b.nextElementSibling;
    box.innerHTML=cats.map(c=>`<p>${esc(c.name)}: Rs. ${c.price}, ${c.available_quantity} left</p><input type="number" min="1" value="1" aria-label="Quantity"><button data-c="${c.id}">${c.available_quantity?"Book and pay":"Join waitlist"}</button>`).join("");
    box.querySelectorAll("button").forEach((x,i)=>x.onclick=()=>run(async()=>{
      x.disabled=true;
      try{
        const req={event_id:id,ticket_category_id:+x.dataset.c,quantity:+x.previousElementSibling.value};
        if(!cats[i].available_quantity){await api("/waitlist/",req);return say("You are on the waitlist.");}
        const bk=await api("/bookings/",req);
        await api(`/bookings/${bk.id}/payment`,null,"POST");
        await api(`/tickets/bookings/${bk.id}/generate`,null,"POST");
        await show("Tickets");say("Booked and paid (simulated).");
      } finally {x.disabled=false;}
    }));
  }));
 },
 async Tickets(){
  const t=await api("/tickets/my-tickets"), list=Array.isArray(t)?t:t.tickets||[];
  $("#view").innerHTML=list.map(k=>card(`<h3>Event ${k.event_id}</h3><p>${esc(k.status)}</p><div class="qr" data-code="${esc(k.ticket_code)}"></div><small>${esc(k.ticket_code)}</small>`,"ticket")).join("")||"No tickets yet. Book one from Events.";
  if(window.QRCode) document.querySelectorAll(".qr").forEach(q=>new QRCode(q,{text:q.dataset.code,width:160,height:160}));
 },
 async Bookings(){
  $("#view").innerHTML=(await api("/bookings/my-bookings")).map(b=>card(`<h3>Booking ${b.id}</h3><p>${b.quantity} ticket(s), Rs. ${b.total_amount}</p><p>${esc(b.status)} ${esc(b.payment_reference)}</p>`)).join("")||"No bookings yet.";
 },
 async "Hire a venue"(){
  const v=(await api("/venues/")).filter(x=>x.private_hire_available), mine=await api("/hire/my-requests");
  $("#view").innerHTML=card(`<form id="h"><label>Venue<select name="venue_id">${v.map(x=>`<option value="${x.id}">${esc(x.name)} (up to ${x.capacity})</option>`).join("")}</select></label><label>Start<input type="datetime-local" name="start_time" required></label><label>End<input type="datetime-local" name="end_time" required></label><label>Guests<input type="number" name="guest_count" min="1" required></label><label>Purpose<textarea name="purpose" minlength="5" required></textarea></label><button>Send request</button></form>`)+mine.map(r=>card(`<h3>${when(r.start_time)}</h3><p>${esc(r.purpose)}</p><p>${esc(r.status)} ${esc(r.admin_note)}</p>`)).join("");
  $("#h").onsubmit=e=>{e.preventDefault();run(async()=>{const d=Object.fromEntries(new FormData(e.target));d.venue_id=+d.venue_id;d.guest_count=+d.guest_count;await api("/hire/",d);await show("Hire a venue");say("Request sent.");});};
 }
};
const run=f=>{say("");return f().catch(e=>say(e.message));};
function show(n){document.querySelectorAll("nav button").forEach(b=>b.setAttribute("aria-current",b.textContent===n));return run(views[n]);}
for(const n in views){const b=document.createElement("button");b.textContent=n;b.onclick=()=>show(n);$("nav").append(b);}
show("Events");
api("/auth/me").then(u=>{if(u.role!=="attendee") location.href=u.role==="admin"?"/admin":u.role==="gate_staff"?"/scanner":"/login";}).catch(e=>say(e.message));

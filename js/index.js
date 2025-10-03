
const $ = (sel) => document.querySelector(sel);
const weekdayName = (d) => d.toLocaleDateString(undefined, { weekday: 'long' });
const monthShort = (d) => d.toLocaleDateString(undefined, { month: 'short' });

const WMO = {
  0:{t:'Sunny', ico:'☀️'}, 1:{t:'Mostly Sunny', ico:'🌤️'}, 2:{t:'Partly Cloudy', ico:'⛅'}, 3:{t:'Cloudy', ico:'☁️'},
  61:{t:'Rainy', ico:'🌧️'}, 80:{t:'Showers', ico:'🌦️'}, 95:{t:'Thunder', ico:'⛈️'}
};


function updateClock(){
  const now = new Date();
  const hrs = now.getHours();
  const mins = String(now.getMinutes()).padStart(2,'0');
  $('#clock').textContent = `${hrs}:${mins}`;
  $('#daydate').textContent = `${weekdayName(now)}, ${monthShort(now)}`;
}
setInterval(updateClock, 30_000); // half-minute for snappy updates

function showAlert(message, type='danger'){
  $('#alertPlaceholder').innerHTML = `
    <div class="alert alert-${type} alert-dismissible fade show" role="alert">
      ${message}
      <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
    </div>`;
}


async function geocode(name){
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1&language=en&format=json`;
  const res = await fetch(url);
  const j = await res.json();
  if(!j.results || j.results.length===0) throw new Error('City not found');
  const r = j.results[0];
  return {lat:r.latitude, lon:r.longitude, name:`${r.name}${r.country?`, ${r.country}`:''}`};
}

async function fetchWeather(lat, lon){
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude: lat, longitude: lon, current_weather: 'true',
    daily: 'weathercode,temperature_2m_max,temperature_2m_min', timezone:'auto'
  });
  const res = await fetch(url); return res.json();
}

function parseWeather(json){
  const cur = json.current_weather ?? {};
  const d = json.daily ?? {};
  const days = (d.time||[]).map((t,i)=>({
    time: t,
    code: d.weathercode?.[i],
    tmax: d.temperature_2m_max?.[i],
    tmin: d.temperature_2m_min?.[i],
  }));
  return { current:{ temp:cur.temperature, code:cur.weathercode }, days };
}

function applyCurrent({temp, code}, placeName){
  const meta = WMO[code] || {t:'—', ico:'⛅'};
  $('#summary').textContent = meta.t;
  $('#heroIcon').textContent = meta.ico;
  $('#currentTemp').textContent = `${Math.round(temp ?? 0)}°`;
  $('#placeTag').textContent = placeName;
}

function applyStrip(days){
  const wrap = $('#strip');
  wrap.innerHTML = '';
  // 4 items including today
  days.slice(0,4).forEach(day=>{
    const meta = WMO[day.code] || {t:'—', ico:'⛅'};
    const d = new Date(day.time);
    const el = document.createElement('div');
    el.className = 'col';
    el.innerHTML = `
      <div class="py-3">
        <div class="small">${weekdayName(d).slice(0,3)}</div>
        <div class="wx-mini-ico">${meta.ico}</div>
        <div class="small">${meta.t}</div>
        <div class="wx-mini-temp mt-1">${Math.round(day.tmax)}°</div>
      </div>`;
    wrap.appendChild(el);
  })
}

async function loadByCity(name){
  try{
    $('#placeTag').textContent = 'Loading...';
    const place = await geocode(name);
    const data = await fetchWeather(place.lat, place.lon);
    const parsed = parseWeather(data);
    applyCurrent(parsed.current, place.name);
    applyStrip(parsed.days);
    updateClock();
    showAlert(`Showing weather for <strong>${place.name}</strong>.`, 'success');
  }catch(e){
    $('#placeTag').textContent = 'Not found';
    showAlert(e.message || 'Something went wrong');
  }
}


$('#searchBtn').addEventListener('click',()=>{
  const val = $('#q').value.trim();
  if(val) loadByCity(val);
});
$('#q').addEventListener('keydown',e=>{ if(e.key==='Enter') $('#searchBtn').click(); });
$('#useLocation').addEventListener('click', async ()=>{
  if(!navigator.geolocation) return loadByCity('Cairo');
  navigator.geolocation.getCurrentPosition(async pos=>{
    try{
      const {latitude:lat, longitude:lon} = pos.coords;
      const data = await fetchWeather(lat, lon);
      const parsed = parseWeather(data);
      let name = `Lat ${lat.toFixed(2)}, Lon ${lon.toFixed(2)}`;
      try{
        const r = await fetch(`https://geocoding-api.open-meteo.com/v1/reverse?latitude=${lat}&longitude=${lon}&language=en`).then(r=>r.json());
        name = r?.results?.[0] ? `${r.results[0].name}, ${r.results[0].country||''}` : name;
      }catch{}
      applyCurrent(parsed.current, name);
      applyStrip(parsed.days);
      updateClock();
      showAlert(`Showing weather for <strong>${name}</strong>.`, 'success');
    }catch(err){ showAlert('Could not load your location'); }
  }, ()=>loadByCity('Cairo'));
});


updateClock();
loadByCity('Cairo');


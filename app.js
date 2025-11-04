const STORAGE_KEY = 'journalEntries';

function loadEntries() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function saveEntries(entries) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}

function formatDate(iso) {
  const d = new Date(iso);
  return d.toLocaleString();
}

function render() {
  const container = document.getElementById('entriesList');
  if (!container) return;
  const entries = loadEntries();
  if (!entries.length) {
    container.innerHTML = '<p class="empty">No entries yet.</p>';
    return;
  }
  container.innerHTML = '';
  entries
    .slice()
    .reverse()
    .forEach(({ id, text, createdAt }) => {
      const item = document.createElement('article');
      item.className = 'entry-item';

      const header = document.createElement('header');
      header.className = 'entry-header';
      const time = document.createElement('time');
      time.dateTime = createdAt;
      time.textContent = formatDate(createdAt);
      header.appendChild(time);

      const content = document.createElement('p');
      content.className = 'entry-text';
      content.textContent = text;

      item.appendChild(header);
      item.appendChild(content);
      container.appendChild(item);
    });
}

function onSave() {
  const textarea = document.getElementById('entryText');
  if (!textarea) return;
  const text = textarea.value.trim();
  if (!text) return;

  const entries = loadEntries();
  const entry = {
    id: (typeof crypto !== 'undefined' && crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()),
    text,
    createdAt: new Date().toISOString()
  };
  entries.push(entry);
  saveEntries(entries);
  textarea.value = '';
  render();
}

function mountJournal() {
  const saveBtn = document.getElementById('saveBtn');
  if (saveBtn) saveBtn.addEventListener('click', onSave);
  render();
}

function mountGreeting() {
  const greeting = document.createElement('p');
  greeting.className = 'greeting';
  const now = new Date();
  const hours = now.getHours();
  if (hours < 12) {
    greeting.textContent = 'Good morning!';
  } else if (hours < 18) {
    greeting.textContent = 'Good afternoon!';
  } else {
    greeting.textContent = 'Good evening!';
  }
  document.body.appendChild(greeting);
}

// Weather widget
const OPENWEATHER_API_KEY = (window.OPENWEATHER_API_KEY || '');
const NYC_COORDS = { lat: 40.7128, lon: -74.0060 };

async function fetchWithTimeout(resource, options = {}) {
  const { timeout = 10000 } = options;
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(resource, { ...options, signal: controller.signal });
    return response;
  } finally {
    clearTimeout(id);
  }
}

function iconUrl(icon) {
  return `https://openweathermap.org/img/wn/${icon}@2x.png`;
}

function formatDay(ts, locale = undefined) {
  return new Date(ts * 1000).toLocaleDateString(locale, { weekday: 'short' });
}

function conditionColor(main) {
  const m = (main || '').toLowerCase();
  if (m.includes('clear')) return 'from-amber-400 to-orange-500';
  if (m.includes('cloud')) return 'from-slate-400 to-slate-600';
  if (m.includes('rain') || m.includes('drizzle')) return 'from-sky-400 to-blue-600';
  if (m.includes('thunder')) return 'from-indigo-500 to-purple-700';
  if (m.includes('snow')) return 'from-cyan-300 to-blue-500';
  if (m.includes('mist') || m.includes('fog') || m.includes('haze')) return 'from-gray-300 to-gray-500';
  return 'from-emerald-400 to-emerald-700';
}

async function getDailyWeatherNYC() {
  // Free-plan fallback using 2.5 endpoints: current + 5-day/3-hour forecast aggregated to daily
  if (!OPENWEATHER_API_KEY) {
    throw new Error('Missing OpenWeather API key. Set window.OPENWEATHER_API_KEY before loading app.js or replace OPENWEATHER_API_KEY.');
  }
  const city = 'New York,US';
  const q = encodeURIComponent(city);
  const currentUrl = `https://api.openweathermap.org/data/2.5/weather?q=${q}&units=metric&appid=${OPENWEATHER_API_KEY}`;
  const forecastUrl = `https://api.openweathermap.org/data/2.5/forecast?q=${q}&units=metric&appid=${OPENWEATHER_API_KEY}`;

  const [currentRes, forecastRes] = await Promise.all([
    fetchWithTimeout(currentUrl, { timeout: 12000 }),
    fetchWithTimeout(forecastUrl, { timeout: 12000 })
  ]);

  if (!currentRes.ok) {
    const txt = await currentRes.text().catch(() => '');
    throw new Error(`OpenWeather error ${currentRes.status}: ${txt || currentRes.statusText}`);
  }
  if (!forecastRes.ok) {
    const txt = await forecastRes.text().catch(() => '');
    throw new Error(`OpenWeather error ${forecastRes.status}: ${txt || forecastRes.statusText}`);
  }

  const current = await currentRes.json();
  const forecast = await forecastRes.json();

  function dayKey(tsMs) {
    const d = new Date(tsMs);
    return `${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}`;
  }
  function pickIconFromGroup(items) {
    // Pick icon around midday if possible, else first
    const noon = items.find(x => x.dt_txt && x.dt_txt.includes('12:00:00'));
    const sel = noon || items[Math.floor(items.length/2)] || items[0];
    return sel.weather && sel.weather[0] ? sel.weather[0].icon : '01d';
  }
  function pickMainFromGroup(items) {
    const noon = items.find(x => x.dt_txt && x.dt_txt.includes('12:00:00'));
    const sel = noon || items[Math.floor(items.length/2)] || items[0];
    return sel.weather && sel.weather[0] ? sel.weather[0].main : '';
  }
  function avgTemp(items) {
    const temps = items.map(i => (i.main && typeof i.main.temp === 'number') ? i.main.temp : null).filter(v => v !== null);
    if (!temps.length) return null;
    return temps.reduce((a,b)=>a+b,0) / temps.length;
  }

  // Group forecast by calendar day
  const groups = new Map();
  for (const it of (forecast.list || [])) {
    const k = dayKey(it.dt * 1000);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(it);
  }

  const todayKey = dayKey(Date.now());
  const orderedKeys = Array.from(groups.keys()).sort((a,b)=> new Date(a) - new Date(b));
  const nextKeys = orderedKeys.filter(k => k !== todayKey).slice(0, 5);

  const todayLike = {
    dt: Math.floor(Date.now()/1000),
    temp: { day: current.main ? Math.round(current.main.temp) : null },
    weather: [ { main: current.weather && current.weather[0] ? current.weather[0].description : '', icon: (current.weather && current.weather[0] ? current.weather[0].icon : '01d') } ]
  };
  const nextDaysLike = nextKeys.map(k => {
    const items = groups.get(k) || [];
    const t = avgTemp(items);
    return {
      dt: Math.floor(new Date(k).getTime()/1000),
      temp: { day: t !== null ? Math.round(t) : null },
      weather: [ { main: pickMainFromGroup(items), icon: pickIconFromGroup(items) } ]
    };
  });

  return { daily: [todayLike, ...nextDaysLike] };
}

function renderWeatherLoading() {
  const root = document.getElementById('weatherRoot');
  if (!root) return;
  root.innerHTML = `
    <div class="flex items-center gap-3 text-slate-300">
      <svg class="animate-spin h-5 w-5 text-slate-300" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"></path></svg>
      <span>Loading New York weather…</span>
    </div>
  `;
}

function renderWeatherError(message) {
  const root = document.getElementById('weatherRoot');
  if (!root) return;
  root.innerHTML = `
    <div class="p-4 rounded-xl border border-red-500/30 bg-red-500/10 text-red-200">
      <p class="font-semibold">Weather unavailable</p>
      <p class="text-sm opacity-90">${message}</p>
    </div>
  `;
}

function renderWeather(data) {
  const root = document.getElementById('weatherRoot');
  if (!root) return;
  const today = data.daily && data.daily[0] ? data.daily[0] : null;
  const nextDays = (data.daily || []).slice(1, 6);
  const main = today && today.weather && today.weather[0] ? today.weather[0].main : '';
  const grad = conditionColor(main);
  const todayIcon = today && today.weather && today.weather[0] ? today.weather[0].icon : '01d';
  const todayDesc = today && today.weather && today.weather[0] ? today.weather[0].description : '';
  const todayTemp = today && today.temp ? Math.round(today.temp.day) : '';

  root.innerHTML = `
    <div class="grid gap-4 sm:grid-cols-2">
      <div class="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br ${grad} text-white shadow-lg">
        <div class="p-5 flex items-center gap-4">
          <img alt="" class="h-14 w-14 drop-shadow" src="${iconUrl(todayIcon)}" />
          <div>
            <p class="text-white/80 text-sm">New York, Today</p>
            <p class="text-3xl font-semibold">${todayTemp}°C</p>
            <p class="capitalize text-white/90">${todayDesc}</p>
          </div>
        </div>
      </div>
      <div class="rounded-2xl border border-white/10 bg-slate-900/60 shadow-lg">
        <div class="p-4">
          <p class="text-slate-300 font-semibold mb-3">Next Days</p>
          <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
            ${nextDays.map(d => {
              const w = d.weather && d.weather[0];
              const icon = w ? w.icon : '01d';
              const desc = w ? w.main : '';
              const t = d.temp ? Math.round(d.temp.day) : '';
              return `
              <div class="group rounded-xl border border-white/10 bg-slate-800/60 p-3 transition duration-300 hover:translate-y-[-2px] hover:bg-slate-800/80">
                <p class="text-slate-400 text-sm">${formatDay(d.dt)}</p>
                <img alt="" class="h-10 w-10 my-1" src="${iconUrl(icon)}" />
                <p class="text-slate-200 font-semibold">${t}°C</p>
                <p class="text-slate-300 text-sm">${desc}</p>
              </div>`;
            }).join('')}
          </div>
        </div>
      </div>
    </div>
  `;
}

async function mountWeather() {
  const container = document.getElementById('weather');
  if (!container) return;
  renderWeatherLoading();
  try {
    const data = await getDailyWeatherNYC();
    renderWeather(data);
  } catch (err) {
    renderWeatherError(err && err.message ? err.message : 'Unknown error');
  }
}

window.addEventListener('DOMContentLoaded', () => {
  mountJournal();
  mountGreeting();
  mountWeather();
});

const $ = id => document.getElementById(id);
const home = {name:"Tashkent",country:"Uzbekistan",lat:41.2995,lon:69.2401};
let current = {...home};
let isFahrenheit = false;
const themeStorageKey = "skysense-color-theme";
let isDarkMode = loadSavedTheme();
let lastData = null;
let currentView = "dashboard";
let globeRotation = -Math.PI * 69 / 180;
let globeDrawFrame = 0;
let globeFrame = 0;
let lastGlobeFrame = 0;
let globeCountries = (window.SKY_COUNTRIES?.features || []).filter(feature=>feature.geometry&&feature.properties?.name);
let cityWeather = {};
let weatherRequest = 0;
let globeDragging = false;
let globeDragX = 0;
let globeDragRotation = 0;
let globeDragMoved = false;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const weatherCodes = {0:"Clear sky",1:"Mainly clear",2:"Partly cloudy",3:"Overcast",45:"Fog",48:"Rime fog",51:"Light drizzle",53:"Drizzle",55:"Dense drizzle",61:"Slight rain",63:"Rain",65:"Heavy rain",71:"Light snow",73:"Snow",75:"Heavy snow",80:"Rain showers",81:"Rain showers",82:"Heavy showers",95:"Thunderstorm",96:"Thunderstorm with hail",99:"Thunderstorm with hail"};
const weatherIconAssets = {
  moon:"assets/icons/weather/moon.png",
  themeSun:"assets/icons/weather/sun-theme.png",
  thermometer:"assets/icons/weather/thermometer.png",
  windWhite:"assets/icons/weather/wind-white.png",
  rain:"assets/icons/weather/rain.png",
  humidity:"assets/icons/weather/humidity.png",
  uv:"assets/icons/weather/uv.png",
  cloud:"assets/icons/weather/cloud.png",
  partlyCloudy:"assets/icons/weather/partly-cloudy.png",
  thunderstorm:"assets/icons/weather/thunderstorm.png",
  sunny:"assets/icons/weather/sunny.png",
  moonCloud:"assets/icons/weather/moon-cloud.png",
  wind:"assets/icons/weather/wind.png"
};
const temp = c => Math.round(isFahrenheit ? c*9/5+32 : c);
const unit = () => isFahrenheit ? "°F" : "°C";
const time = value => value ? value.slice(11,16) : "--:--";
const globeCanvas = $("globeCanvas");
const globeContext = globeCanvas.getContext("2d");

function toast(message){
  const el=$("toast");
  el.textContent=message;
  el.classList.add("show");
  setTimeout(()=>el.classList.remove("show"),2600);
}
function loadSavedTheme(){
  try{return localStorage.getItem(themeStorageKey)==="dark"}
  catch(error){console.warn("Saved theme preference is unavailable.",error);return false}
}
function setText(id,value){$(id).textContent=value}
function placeLabel(place=current){return [...new Set([place.name,place.country].filter(Boolean))].join(", ")}
function updatePlaceLabels(){
  setText("locationName",placeLabel());
  document.querySelectorAll("[data-current-place]").forEach(el=>{el.textContent=placeLabel()});
  setText("globeSelectedName",placeLabel());
}
function syncUnitButtons(){
  setText("unitBtn",unit());
  setText("settingsUnitBtn",`Switch to ${isFahrenheit?"°C":"°F"}`);
}
function syncThemeControls(){
  const nextMode=isDarkMode?"light":"dark";
  const label=`Switch to ${nextMode} mode`;
  document.body.dataset.theme=isDarkMode?"dark":"light";
  $("themeIcon").src=isDarkMode?weatherIconAssets.themeSun:weatherIconAssets.moon;
  $("themeBtn").title=label;
  $("themeBtn").setAttribute("aria-label",label);
  setText("themeModeBtn",label);
}
function toggleTheme(){
  isDarkMode=!isDarkMode;
  syncThemeControls();
  try{localStorage.setItem(themeStorageKey,isDarkMode?"dark":"light")}
  catch(error){console.warn("Could not save theme preference.",error);toast("Theme changed for this visit, but the preference could not be saved.")}
}
async function geocode(name,language="en"){
  const res=await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=10&language=${language}&format=json`);
  if(!res.ok) throw new Error("Could not search for that city or country.");
  const data=await res.json();
  if(!data.results?.length) throw new Error("Place not found. Try another city or country name.");
  const result=data.results[0];
  return {name:result.name,country:result.country||"",lat:result.latitude,lon:result.longitude};
}
const assistantPlaces=[
  {pattern:/\b(?:tayland|tailand|thailand)(?:da|ning|ni|ga)?\b/i,search:"Bangkok"},
  {pattern:/\b(?:uzbekistan|uzbekiston|o['ʻ’`]?zbekiston)(?:da|ning|ni|ga)?\b/i,search:"Tashkent"},
  {pattern:/\b(?:turkiya|turkey)(?:da|ning|ni|ga)?\b/i,search:"Ankara"},
  {pattern:/\b(?:qozog['ʻ’`]?iston|kazakhstan)(?:da|ning|ni|ga)?\b/i,search:"Astana"},
  {pattern:/\b(?:rossiya|russia)(?:da|ning|ni|ga)?\b/i,search:"Moscow"},
  {pattern:/\b(?:hindiston|india)(?:da|ning|ni|ga)?\b/i,search:"New Delhi"},
  {pattern:/\b(?:xitoy|china)(?:da|ning|ni|ga)?\b/i,search:"Beijing"},
  {pattern:/\b(?:yaponiya|japan)(?:da|ning|ni|ga)?\b/i,search:"Tokyo"},
  {pattern:/\b(?:germaniya|germany)(?:da|ning|ni|ga)?\b/i,search:"Berlin"},
  {pattern:/\b(?:fransiya|france)(?:da|ning|ni|ga)?\b/i,search:"Paris"},
  {pattern:/\b(?:misr|egypt)(?:da|ning|ni|ga)?\b/i,search:"Cairo"},
  {pattern:/\b(?:indoneziya|indonesia)(?:da|ning|ni|ga)?\b/i,search:"Jakarta"},
  {pattern:/\b(?:malayziya|malaysia)(?:da|ning|ni|ga)?\b/i,search:"Kuala Lumpur"},
  {pattern:/\b(?:vyetnam|vietnam)(?:da|ning|ni|ga)?\b/i,search:"Hanoi"},
  {pattern:/\b(?:singapur|singapore)(?:da|ning|ni|ga)?\b/i,search:"Singapore"}
];
const assistantQuestionWords=new Set("what is the weather temperature temp how much hot cold in at for now today current tell me please degrees degree celsius fahrenheit nechi nechchi necha gradus daraja darajada hozir hozirgi bugun bugungi harorat harorati obhavo havo ob qanaqa qaysi davlat davlatda shu uchun ayt ayting".split(" "));
const uzbekWeatherPattern=/\b(?:nechi|nechchi|necha|gradus|daraja|harorat|hozir|bugun|ob.?havo|davlat)\b|(?:неча|даража|ҳарорат|об.?ҳаво|ҳозир)/i;
const uzbekWeatherConditions={0:"Ochiq havo",1:"Asosan ochiq",2:"Qisman bulutli",3:"Bulutli",45:"Tuman",48:"Tuman",51:"Mayda yomg‘ir",53:"Yomg‘ir",55:"Kuchli yomg‘ir",61:"Yengil yomg‘ir",63:"Yomg‘ir",65:"Kuchli yomg‘ir",71:"Yengil qor",73:"Qor",75:"Kuchli qor",80:"Yomg‘ir",81:"Yomg‘ir",82:"Kuchli yomg‘ir",95:"Momaqaldiroq",96:"Do‘l va momaqaldiroq",99:"Do‘l va momaqaldiroq"};
function assistantPlaceFromQuestion(question){
  for(const entry of assistantPlaces)if(entry.pattern.test(question))return entry.search;
  return question.toLowerCase()
    .replace(/[^\w\u00c0-\u024f\u0400-\u04ff'ʻ’-]+/g," ")
    .split(/\s+/)
    .filter(word=>word&&!assistantQuestionWords.has(word))
    .join(" ")
    .trim();
}
function addAssistantMessage(text,kind){
  const message=document.createElement("p");
  message.className=`assistant-message ${kind}`;
  message.textContent=text;
  $("assistantMessages").append(message);
  $("assistantMessages").scrollTop=$("assistantMessages").scrollHeight;
}
function toggleAssistant(open){
  const panel=$("assistantPanel");
  const shouldOpen=typeof open==="boolean"?open:panel.hidden;
  panel.hidden=!shouldOpen;
  $("assistantToggle").setAttribute("aria-expanded",String(shouldOpen));
  if(shouldOpen)$("assistantInput").focus();
  else $("assistantToggle").focus();
}
async function answerWeatherQuestion(question){
  const isUzbek=uzbekWeatherPattern.test(question);
  const placeName=assistantPlaceFromQuestion(question);
  if(!placeName){
    addAssistantMessage(isUzbek?"Qaysi shahar yoki davlatni nazarda tutdingiz? Masalan: Tailand necha gradus?":"Which city or country do you mean? For example: How warm is Thailand?", "assistant-reply");
    return;
  }
  const mappedPlace=assistantPlaces.some(entry=>entry.search===placeName);
  let place;
  try{
    place=await geocode(placeName,isUzbek&&!mappedPlace?"uz":"en");
  }catch(error){
    if(isUzbek&&!mappedPlace){
      try{place=await geocode(placeName,"en")}
      catch{addAssistantMessage("Bu joyni topa olmadim. Shahar yoki davlat nomini boshqacha yozib ko‘ring.","assistant-reply");return}
    }else{
      addAssistantMessage(isUzbek?"Bu joyni topa olmadim. Shahar yoki davlat nomini tekshirib ko‘ring.":"I couldn't find that place. Please check the city or country name.","assistant-reply");
      return;
    }
  }
  try{
    const url=`https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}&current=temperature_2m,weather_code&timezone=auto`;
    const response=await fetch(url);
    if(!response.ok)throw new Error("Weather service unavailable.");
    const data=await response.json();
    const temperature=`${temp(data.current.temperature_2m)}${unit()}`;
    const condition=isUzbek?(uzbekWeatherConditions[data.current.weather_code]||"Ob-havo ma’lumoti"):(weatherCodes[data.current.weather_code]||"Current conditions");
    const label=placeLabel(place);
    addAssistantMessage(isUzbek?`${label}da hozir ${temperature}. ${condition}.`:`It's currently ${temperature} in ${label}. ${condition}.`,"assistant-reply");
  }catch{
    addAssistantMessage(isUzbek?"Kechirasiz, hozir ob-havo ma’lumotini olib bo‘lmadi. Birozdan keyin qayta urinib ko‘ring.":"Sorry, live weather is unavailable right now. Please try again shortly.","assistant-reply");
  }
}
async function loadWeather(){
  const request=++weatherRequest;
  updatePlaceLabels();
  setText("conditionText","Loading weather…");
  setText("viewCondition","Loading weather…");
  setText("globeCondition","Loading current weather…");
  const url=`https://api.open-meteo.com/v1/forecast?latitude=${current.lat}&longitude=${current.lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,wind_speed_10m&hourly=temperature_2m,precipitation_probability,uv_index,weather_code,is_day,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset&timezone=auto&forecast_days=3`;
  try{
    const res=await fetch(url);
    if(!res.ok) throw new Error("Weather service unavailable.");
    const data=await res.json();
    if(request!==weatherRequest) return;
    lastData=data;
    render(data);
  }catch(error){
    if(request!==weatherRequest) return;
    setText("conditionText","Weather unavailable");
    setText("viewCondition","Weather unavailable");
    setText("globeCondition","Weather unavailable");
    toast(error.message);
  }
}
function render(data){
  const currentWeather=data.current;
  const days=data.daily;
  const hourIndex=Math.max(0,data.hourly.time.findIndex(value=>value.slice(0,13)===currentWeather.time.slice(0,13)));
  const condition=weatherCodes[currentWeather.weather_code]||"Current conditions";
  const feels=temp(currentWeather.apparent_temperature);
  const feelsText=`${feels}${unit()}`;
  const wind=Math.round(currentWeather.wind_speed_10m);
  const rain=data.hourly.precipitation_probability[hourIndex]??0;
  const uv=data.hourly.uv_index[hourIndex]??0;

  setText("currentTemp",temp(currentWeather.temperature_2m));
  setText("currentUnit",unit());
  setText("conditionText",condition);
  setText("feelsText",`Feels like ${feelsText}`);
  setText("feelsMetric",feelsText);
  setText("feelsCondition",currentWeather.apparent_temperature>currentWeather.temperature_2m?"Warmer than actual":"Feels comfortable");
  setText("windMetric",wind);
  setText("windCondition",wind>25?"Breezy":"Light breeze");
  setText("humidityMetric",currentWeather.relative_humidity_2m);
  setText("humidityCondition",currentWeather.relative_humidity_2m>70?"Humid air":"Comfortable level");
  setText("cloudMetric",currentWeather.cloud_cover);
  setText("rainMetric",rain);
  setText("uvMetric",Math.round(uv*10)/10);
  setText("uvCondition",uv>=6?"High exposure":uv>=3?"Moderate":"Low exposure");
  setText("sunrise",time(days.sunrise[0]));
  setText("sunset",time(days.sunset[0]));
  setText("sunriseSide",time(days.sunrise[0]));
  setText("sunsetSide",time(days.sunset[0]));
  setText("tomorrowSunrise",time(days.sunrise[1]));
  setText("tomorrowSunset",time(days.sunset[1]));
  const duration=(new Date(days.sunset[0])-new Date(days.sunrise[0]))/60000;
  setText("dayLength",`${Math.floor(duration/60)}h ${Math.round(duration%60)}m`);
  const tip=currentWeather.weather_code>=61?"Rain is expected. Consider taking an umbrella before heading out.":currentWeather.wind_speed_10m>25?"It is breezy outside. Secure loose items and enjoy the fresh air.":uv>=6?"UV levels are high. Consider sun protection when outdoors.":"Conditions look manageable. Have a great day.";
  setText("weatherTip",tip);
  $("forecastStrip").innerHTML=days.time.slice(0,3).map((date,index)=>`<div class="forecast-mini">${weatherIconMarkup(days.weather_code[index],true,"weather-emoji")}<strong>${temp(days.temperature_2m_max[index])}${unit()}</strong><small>${index===0?"Today":new Date(`${date}T12:00:00`).toLocaleDateString("en",{weekday:"long"})}</small><small class="muted">${temp(days.temperature_2m_min[index])}${unit()} low</small></div>`).join("");
  renderWeatherView(currentWeather,feelsText,wind,rain,uv,tip);
  renderForecastViews(data,hourIndex);
  drawChart(data,hourIndex);
  updateGlobeWeather(currentWeather);
  drawGlobe();
}
function renderWeatherView(weather,feelsText,wind,rain,uv,tip){
  setText("viewCurrentTemp",temp(weather.temperature_2m));
  setText("viewCurrentUnit",unit());
  setText("viewCondition",weatherCodes[weather.weather_code]||"Current conditions");
  setText("viewFeels",`Feels like ${feelsText}`);
  setWeatherIcon("viewWeatherIcon",weather.weather_code,weather.is_day===1);
  setText("viewFeelsMetric",feelsText);
  setText("viewFeelsCondition",weather.apparent_temperature>weather.temperature_2m?"Warmer than actual":"Feels comfortable");
  setText("viewWindMetric",wind);
  setText("viewWindCondition",wind>25?"Breezy":"Light breeze");
  setText("viewRainMetric",rain);
  setText("viewHumidityMetric",weather.relative_humidity_2m);
  setText("viewHumidityCondition",weather.relative_humidity_2m>70?"Humid air":"Comfortable level");
  setText("viewUvMetric",Math.round(uv*10)/10);
  setText("viewUvCondition",uv>=6?"High exposure":uv>=3?"Moderate":"Low exposure");
  setText("viewCloudMetric",weather.cloud_cover);
  setText("viewWeatherTip",tip);
}
function renderForecastViews(data,hourIndex){
  const hours=data.hourly.time.slice(hourIndex,hourIndex+12);
  $("hourlyForecast").innerHTML=hours.map((hour,index)=>{
    const dataIndex=hourIndex+index;
    const code=data.hourly.weather_code[dataIndex]??data.daily.weather_code[0];
    const isDay=data.hourly.is_day[dataIndex]===1;
    const windSpeed=data.hourly.wind_speed_10m[dataIndex]??0;
    return `<article class="hour-card"><small>${time(hour)}</small>${weatherIconMarkup(code,isDay,"hour-weather-icon",windSpeed)}<strong>${temp(data.hourly.temperature_2m[dataIndex])}${unit()}</strong><small>${data.hourly.precipitation_probability[dataIndex]??0}% rain</small></article>`;
  }).join("");
  const days=data.daily.time.slice(0,3);
  const cards=days.map((date,index)=>{
    const label=new Date(`${date}T12:00:00`).toLocaleDateString("en",{weekday:"long",month:"short",day:"numeric"});
    const condition=weatherCodes[data.daily.weather_code[index]]||"Current conditions";
    return {date,label,condition,icon:weatherIconMarkup(data.daily.weather_code[index]),high:temp(data.daily.temperature_2m_max[index]),low:temp(data.daily.temperature_2m_min[index])};
  });
  $("forecastDays").innerHTML=cards.map((day,index)=>`<article class="day-card"><div><p class="eyebrow">${index===0?"TODAY":"FORECAST"}</p><h3>${day.label}</h3></div>${day.icon.replace('class="weather-icon"','class="day-weather-icon"')}<p>${day.condition}</p><div class="day-temperatures"><strong>${day.high}°</strong><span>${day.low}°</span></div></article>`).join("");
  $("calendarDays").innerHTML=cards.map((day,index)=>`<article class="calendar-card"><div class="calendar-date"><span>${new Date(`${day.date}T12:00:00`).toLocaleDateString("en",{weekday:"short"}).toUpperCase()}</span><strong>${new Date(`${day.date}T12:00:00`).getDate()}</strong><small>${new Date(`${day.date}T12:00:00`).toLocaleDateString("en",{month:"long"})}</small></div><div class="calendar-weather">${day.icon}<div><h2>${day.condition}</h2><p>${index===0?"Today":"Daily outlook"}</p></div></div><div class="day-temperatures"><strong>${day.high}°${unit()}</strong><span>${day.low}°${unit()}</span></div></article>`).join("");
}
function weatherIconPath(code,isDay=true,windSpeed=0){
  if(windSpeed>=35)return weatherIconAssets.windWhite;
  if(code===0)return isDay?weatherIconAssets.sunny:weatherIconAssets.moon;
  if([1,2].includes(code))return isDay?weatherIconAssets.partlyCloudy:weatherIconAssets.moonCloud;
  if([45,48].includes(code))return weatherIconAssets.cloud;
  if([51,53,55,61,63,65,80,81,82].includes(code))return weatherIconAssets.rain;
  if([95,96,99].includes(code))return weatherIconAssets.thunderstorm;
  if([71,73,75].includes(code))return weatherIconAssets.cloud;
  return weatherIconAssets.cloud;
}
function weatherIconMarkup(code,isDay=true,className="weather-icon",windSpeed=0){
  const isWindy=windSpeed>=35;
  return `<img class="${className}${isWindy?" weather-icon-windy":""}" src="${weatherIconPath(code,isDay,windSpeed)}" alt="">`;
}
function setWeatherIcon(id,code,isDay=true,windSpeed=0){
  const icon=$(id);
  icon.src=weatherIconPath(code,isDay,windSpeed);
  icon.alt=weatherCodes[code]||"Current weather";
}
function drawChart(data,start){
  const values=data.hourly.temperature_2m.slice(start,start+12);
  if(!values.length)return;
  const min=Math.min(...values)-2;
  const max=Math.max(...values)+2;
  const range=Math.max(1,max-min);
  const points=values.map((value,index)=>({x:10+index*(740/Math.max(1,values.length-1)),y:165-((value-min)/range)*135}));
  const path=points.map((point,index)=>`${index?"L":"M"}${point.x},${point.y}`).join(" ");
  $("chartLine").setAttribute("d",path);
  $("chartArea").setAttribute("d",`${path} L${points[points.length-1].x},180 L${points[0].x},180 Z`);
  $("chartDots").innerHTML=points.filter((_,index)=>index%3===0).map(point=>`<circle cx="${point.x}" cy="${point.y}" r="5" fill="#6673f4" stroke="white" stroke-width="3"/>`).join("");
  $("chartTimes").innerHTML=values.filter((_,index)=>index%2===0).slice(0,6).map((_,index)=>`<span>${time(data.hourly.time[start+index*2])}</span>`).join("");
}
async function loadCityCards(){
  const cities=[{name:"London",lat:51.5072,lon:-.1276,cls:"city-london"},{name:"Tokyo",lat:35.6762,lon:139.6503,cls:"city-tokyo"},{name:"Dubai",lat:25.2048,lon:55.2708,cls:"city-dubai"},{name:"Paris",lat:48.8566,lon:2.3522,cls:"city-paris"}];
  await Promise.all(cities.map(async city=>{
    try{
      const response=await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1`);
      if(!response.ok) throw new Error(`Could not load weather for ${city.name}.`);
      cityWeather[city.name]={data:await response.json(),city};
      renderCityCard(city.name);
    }catch(error){
      console.error(error);
      const card=document.querySelector(`.${city.cls}`);
      if(card) card.innerHTML=`<div><b>${city.name}</b><small>Weather unavailable</small></div><strong>--°</strong>`;
    }
  }));
}
function renderCityCard(name){
  const entry=cityWeather[name];
  if(!entry)return;
  const {city,data}=entry;
  const card=document.querySelector(`.${city.cls}`);
  if(!card)return;
  card.innerHTML=`<div><b>${city.name}</b><small>${weatherCodes[data.current.weather_code]||"Weather"}</small><small>H: ${temp(data.daily.temperature_2m_max[0])}${unit()} &nbsp; L: ${temp(data.daily.temperature_2m_min[0])}${unit()}</small></div><strong>${temp(data.current.temperature_2m)}${unit()}</strong>`;
  card.onclick=()=>searchCity(city.name);
}
function renderCityCards(){Object.keys(cityWeather).forEach(renderCityCard)}
async function searchCity(name){
  try{
    current=await geocode(name);
    centerGlobeOn(current.lon);
    await loadWeather();
    return true;
  }catch(error){
    toast(error.message);
    return false;
  }
}
function showView(name){
  const target=document.querySelector(`.view-screen[data-screen="${name}"]`);
  if(!target)return;
  currentView=name;
  document.querySelectorAll(".view-screen").forEach(screen=>{screen.hidden=screen!==target});
  document.querySelectorAll(".nav-item").forEach(button=>{
    const active=button.dataset.view===name;
    button.classList.toggle("active",active);
    if(active)button.setAttribute("aria-current","page");
    else button.removeAttribute("aria-current");
  });
  window.scrollTo({top:0,behavior:"smooth"});
  if(name==="locations")requestAnimationFrame(startGlobeAnimation);
  else if(globeFrame){cancelAnimationFrame(globeFrame);globeFrame=0}
}
function populateCountryList(){
  const select=$("countrySelect");
  const countries=globeCountries.map((feature,index)=>({feature,index})).sort((a,b)=>a.feature.properties.name.localeCompare(b.feature.properties.name));
  select.replaceChildren(new Option("Select a country…",""));
  countries.forEach(({feature,index})=>select.add(new Option(feature.properties.name,String(index))));
  setText("countryCount",`${globeCountries.length} countries and territories`);
}
function getPolygons(feature){
  if(feature.geometry.type==="Polygon")return [feature.geometry.coordinates];
  if(feature.geometry.type==="MultiPolygon")return feature.geometry.coordinates;
  return [];
}
function ringArea(ring){
  let area=0;
  for(let index=0;index<ring.length-1;index++)area+=ring[index][0]*ring[index+1][1]-ring[index+1][0]*ring[index][1];
  return Math.abs(area/2);
}
function featureLocation(feature){
  const polygons=getPolygons(feature);
  let largestRing=null;
  let largestArea=-1;
  polygons.forEach(polygon=>{
    const ring=polygon[0];
    const area=ringArea(ring);
    if(area>largestArea){largestArea=area;largestRing=ring}
  });
  if(!largestRing?.length)return [0,0];
  const center=largestRing.slice(0,-1).reduce((point,coordinate)=>[point[0]+coordinate[0],point[1]+coordinate[1]],[0,0]);
  const location=[center[0]/(largestRing.length-1),center[1]/(largestRing.length-1)];
  return pointInFeature(location[0],location[1],feature)?location:largestRing[0];
}
function pointInRing(longitude,latitude,ring){
  if(ring.length<3)return false;
  const points=[];
  let previousLongitude=ring[0][0];
  points.push([previousLongitude,ring[0][1]]);
  for(let index=1;index<ring.length;index++){
    let adjustedLongitude=ring[index][0];
    while(adjustedLongitude-previousLongitude>180)adjustedLongitude-=360;
    while(adjustedLongitude-previousLongitude< -180)adjustedLongitude+=360;
    points.push([adjustedLongitude,ring[index][1]]);
    previousLongitude=adjustedLongitude;
  }
  const longitudes=points.map(point=>point[0]);
  const minLongitude=Math.min(...longitudes);
  const maxLongitude=Math.max(...longitudes);
  const testLongitude=longitude+360*Math.round(((minLongitude+maxLongitude)/2-longitude)/360);
  if(testLongitude<minLongitude||testLongitude>maxLongitude)return false;
  let inside=false;
  for(let index=0,previous=points.length-1;index<points.length;previous=index++){
    const first=points[index];
    const second=points[previous];
    if((first[1]>latitude)!==(second[1]>latitude)&&testLongitude<(second[0]-first[0])*(latitude-first[1])/(second[1]-first[1])+first[0])inside=!inside;
  }
  return inside;
}
function pointInFeature(longitude,latitude,feature){
  return getPolygons(feature).some(polygon=>pointInRing(longitude,latitude,polygon[0])&&!polygon.slice(1).some(ring=>pointInRing(longitude,latitude,ring)));
}
function centerGlobeOn(longitude){
  globeRotation=-longitude*Math.PI/180;
  drawGlobe();
}
function selectCountry(feature,coordinates){
  const [longitude,latitude]=coordinates;
  current={name:feature.properties.name,country:"",lat:latitude,lon:longitude};
  const featureIndex=globeCountries.indexOf(feature);
  $("countrySelect").value=featureIndex<0?"":String(featureIndex);
  centerGlobeOn(longitude);
  loadWeather();
}
function projectCoordinate(longitude,latitude,centerX,centerY,radius){
  const lon=longitude*Math.PI/180;
  const lat=latitude*Math.PI/180;
  const rotatedLon=lon+globeRotation;
  const x=Math.cos(lat)*Math.sin(rotatedLon);
  const y=Math.sin(lat);
  const depth=Math.cos(lat)*Math.cos(rotatedLon);
  if(depth<=0)return null;
  return {x:centerX+x*radius,y:centerY-y*radius,depth};
}
function appendGlobeLine(coordinates,centerX,centerY,radius){
  let drawing=false;
  for(let index=0;index<coordinates.length;index++){
    const coordinate=coordinates[index];
    const latitude=coordinate[1]*Math.PI/180;
    const rotatedLongitude=coordinate[0]*Math.PI/180+globeRotation;
    const depth=Math.cos(latitude)*Math.cos(rotatedLongitude);
    if(depth<=0){drawing=false;continue}
    const x=centerX+Math.cos(latitude)*Math.sin(rotatedLongitude)*radius;
    const y=centerY-Math.sin(latitude)*radius;
    if(drawing)globeContext.lineTo(x,y);
    else{globeContext.moveTo(x,y);drawing=true}
  }
}
function drawGlobeLine(coordinates,centerX,centerY,radius,color,width){
  globeContext.beginPath();
  appendGlobeLine(coordinates,centerX,centerY,radius);
  globeContext.strokeStyle=color;
  globeContext.lineWidth=width;
  globeContext.stroke();
}
function drawCountryBorders(centerX,centerY,radius){
  globeContext.beginPath();
  globeContext.strokeStyle="#b6f2ff88";
  globeContext.lineWidth=.65;
  globeCountries.forEach(feature=>getPolygons(feature).forEach(polygon=>polygon.forEach(ring=>appendGlobeLine(ring,centerX,centerY,radius))));
  globeContext.stroke();
}
function drawGlobe(){
  if(!globeCanvas||currentView!=="locations")return;
  const bounds=globeCanvas.getBoundingClientRect();
  if(!bounds.width||!bounds.height)return;
  const ratio=Math.min(window.devicePixelRatio||1,2);
  const width=Math.round(bounds.width*ratio);
  const height=Math.round(bounds.height*ratio);
  if(globeCanvas.width!==width||globeCanvas.height!==height){
    globeCanvas.width=width;
    globeCanvas.height=height;
  }
  globeContext.setTransform(ratio,0,0,ratio,0,0);
  const centerX=bounds.width/2;
  const centerY=bounds.height/2;
  const radius=Math.min(bounds.width*.43,bounds.height*.43);
  globeContext.clearRect(0,0,bounds.width,bounds.height);
  const ocean=globeContext.createRadialGradient(centerX-radius*.38,centerY-radius*.45,radius*.08,centerX,centerY,radius);
  ocean.addColorStop(0,"#47d8ee");
  ocean.addColorStop(.58,"#1687d1");
  ocean.addColorStop(1,"#1649a5");
  globeContext.save();
  globeContext.beginPath();
  globeContext.arc(centerX,centerY,radius,0,Math.PI*2);
  globeContext.fillStyle=ocean;
  globeContext.shadowColor="#4d83fa55";
  globeContext.shadowBlur=28;
  globeContext.fill();
  globeContext.clip();
  for(let latitude=-60;latitude<=60;latitude+=30){
    const line=[];
    for(let longitude=-180;longitude<=180;longitude+=5)line.push([longitude,latitude]);
    drawGlobeLine(line,centerX,centerY,radius,"#ffffff32",.7);
  }
  for(let longitude=-150;longitude<=180;longitude+=30){
    const line=[];
    for(let latitude=-85;latitude<=85;latitude+=5)line.push([longitude,latitude]);
    drawGlobeLine(line,centerX,centerY,radius,"#ffffff32",.7);
  }
  drawCountryBorders(centerX,centerY,radius);
  const marker=projectCoordinate(current.lon,current.lat,centerX,centerY,radius);
  if(marker){
    globeContext.beginPath();
    globeContext.arc(marker.x,marker.y,6,0,Math.PI*2);
    globeContext.fillStyle="#ff5c73";
    globeContext.shadowColor="#ff5c73";
    globeContext.shadowBlur=16;
    globeContext.fill();
    globeContext.shadowBlur=0;
    globeContext.beginPath();
    globeContext.arc(marker.x,marker.y,2,0,Math.PI*2);
    globeContext.fillStyle="#fff";
    globeContext.fill();
  }
  globeContext.restore();
  globeContext.beginPath();
  globeContext.arc(centerX,centerY,radius,0,Math.PI*2);
  globeContext.strokeStyle="#b4f7ff";
  globeContext.lineWidth=2;
  globeContext.stroke();
}
function scheduleGlobeDraw(){
  if(globeDrawFrame)return;
  globeDrawFrame=requestAnimationFrame(()=>{globeDrawFrame=0;drawGlobe()});
}
function resizeGlobe(){if(currentView==="locations")scheduleGlobeDraw()}
function animateGlobe(timestamp=0){
  if(currentView!=="locations"){globeFrame=0;return}
  if(!globeDragging&&timestamp-lastGlobeFrame>=1000/24){
    if(lastGlobeFrame)globeRotation+=Math.min(timestamp-lastGlobeFrame,100)*.00005;
    drawGlobe();
    lastGlobeFrame=timestamp;
  }
  globeFrame=requestAnimationFrame(animateGlobe);
}
function startGlobeAnimation(){
  drawGlobe();
  if(!reducedMotion&&!globeFrame){lastGlobeFrame=0;globeFrame=requestAnimationFrame(animateGlobe)}
}
function updateGlobeWeather(weather){
  setText("globeTemperature",temp(weather.temperature_2m));
  setText("globeUnit",unit());
  setText("globeCondition",weatherCodes[weather.weather_code]||"Current conditions");
  renderCityCards();
}
function countryAt(longitude,latitude){
  return globeCountries.find(feature=>pointInFeature(longitude,latitude,feature));
}
function selectCountryAtPointer(event){
  const bounds=globeCanvas.getBoundingClientRect();
  const centerX=bounds.width/2;
  const centerY=bounds.height/2;
  const radius=Math.min(bounds.width*.43,bounds.height*.43);
  const screenX=(event.clientX-bounds.left-centerX)/radius;
  const screenY=(centerY-(event.clientY-bounds.top))/radius;
  if(screenX*screenX+screenY*screenY>1)return;
  const viewZ=Math.sqrt(1-screenX*screenX-screenY*screenY);
  const x=screenX*Math.cos(globeRotation)-viewZ*Math.sin(globeRotation);
  const z=screenX*Math.sin(globeRotation)+viewZ*Math.cos(globeRotation);
  const longitude=Math.atan2(x,z)*180/Math.PI;
  const latitude=Math.asin(screenY)*180/Math.PI;
  const feature=countryAt(longitude,latitude);
  if(!feature){toast("Select a country on the globe.");return}
  selectCountry(feature,[longitude,latitude]);
}
function bindGlobe(){
  globeCanvas.addEventListener("pointerdown",event=>{
    globeDragging=true;
    globeDragMoved=false;
    globeDragX=event.clientX;
    globeDragRotation=globeRotation;
    globeCanvas.setPointerCapture(event.pointerId);
  });
  globeCanvas.addEventListener("pointermove",event=>{
    if(!globeDragging)return;
    const delta=event.clientX-globeDragX;
    if(Math.abs(delta)>4)globeDragMoved=true;
    globeRotation=globeDragRotation+delta*.007;
    scheduleGlobeDraw();
  });
  globeCanvas.addEventListener("pointerup",event=>{
    if(!globeDragMoved)selectCountryAtPointer(event);
    globeDragging=false;
  });
  globeCanvas.addEventListener("pointercancel",()=>{globeDragging=false});
  $("globeReset").addEventListener("click",()=>centerGlobeOn(home.lon));
  $("countrySelect").addEventListener("change",event=>{
    const feature=globeCountries[Number(event.target.value)];
    if(feature)selectCountry(feature,featureLocation(feature));
  });
  window.addEventListener("resize",resizeGlobe);
}

document.querySelectorAll("[data-view]").forEach(button=>button.addEventListener("click",()=>showView(button.dataset.view)));
$("searchForm").addEventListener("submit",async event=>{
  event.preventDefault();
  const query=$("citySearch").value.trim();
  if(query&&await searchCity(query))showView("dashboard");
});
$("refreshBtn").addEventListener("click",()=>{loadWeather();toast("Refreshing weather…")});
$("assistantToggle").addEventListener("click",()=>toggleAssistant());
$("assistantClose").addEventListener("click",()=>toggleAssistant(false));
$("assistantForm").addEventListener("submit",async event=>{
  event.preventDefault();
  const input=$("assistantInput");
  const question=input.value.trim();
  if(!question)return;
  addAssistantMessage(question,"assistant-question");
  input.value="";
  input.disabled=true;
  try{await answerWeatherQuestion(question)}
  finally{input.disabled=false;input.focus()}
});
window.addEventListener("keydown",event=>{if(event.key==="Escape"&&!$("assistantPanel").hidden)toggleAssistant(false)});
$("unitBtn").addEventListener("click",()=>{
  isFahrenheit=!isFahrenheit;
  syncUnitButtons();
  if(lastData)render(lastData);
});
$("settingsUnitBtn").addEventListener("click",()=>{
  isFahrenheit=!isFahrenheit;
  syncUnitButtons();
  if(lastData)render(lastData);
});
$("themeBtn").addEventListener("click",toggleTheme);
$("themeModeBtn").addEventListener("click",toggleTheme);
$("homeCityBtn").addEventListener("click",()=>{
  current={...home};
  centerGlobeOn(home.lon);
  loadWeather();
  showView("dashboard");
});
$("topBtn").addEventListener("click",()=>window.scrollTo({top:0,behavior:"smooth"}));
bindGlobe();
populateCountryList();
syncThemeControls();
syncUnitButtons();
loadWeather();
loadCityCards();

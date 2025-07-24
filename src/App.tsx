import { useState, useEffect } from "react";
import { Home, BookOpen, GraduationCap } from "lucide-react";
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faCloudMoon,
  faSun,
  faCloudSun,
  faMoon,
} from '@fortawesome/free-solid-svg-icons';



type PrayerTimes = {
  Fajr: string;
  Dhuhr: string;
  Asr: string;
  Maghrib: string;
  Isha: string;
  [key: string]: string; 
};


type StateSetter<T> = (value: T | ((prev: T) => T)) => void;



// Zustand-like prayer store (simplified persist manually)
const create = (fn: (set: StateSetter<any>) => any) => {
  const state = fn((newState: any) => {
    Object.assign(state, typeof newState === 'function' ? newState(state) : newState);
  });
  return () => state;
};

const usePrayerStore = create((set) => ({
  location: '',
setLocation: (location: string) => set({ location }),
  times: {
    Fajr: '',
    Dhuhr: '',
    Asr: '',
    Maghrib: '',
    Isha: '',
  },
setTimes: (times: PrayerTimes) => set({ times }),
}));

// Get user coordinates
const getLocation = () => {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation not supported'));
    } else {
      navigator.geolocation.getCurrentPosition(resolve, reject);
    }
  });
};

const reverseGeocode = async (lat: number, lon: number): Promise<string> => {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json`
    );

    if (!res.ok) {
      throw new Error(`HTTP error! status: ${res.status}`);
    }

    const data = await res.json();
    console.log("Reverse geocode data:", data); // Debug log

    const city = data.address?.city 
              || data.address?.town 
              || data.address?.village 
              || data.address?.hamlet 
              || data.address?.county 
              || data.address?.state;
    const country = data.address?.country;

    if (city && country) {
      return `${city}, ${country}`;
    } else {
      throw new Error("City or country missing in response");
    }

  } catch (err) {
    console.error("Reverse geocode failed:", err);
    return "Unknown location";
  }
};


const fallback: PrayerTimes = {
  Fajr: "05:00 AM",
  Dhuhr: "12:00 PM",
  Asr: "03:00 PM",
  Maghrib: "06:30 PM",
  Isha: "08:00 PM"
};



// Prayer times from Aladhan
const fetchPrayerTimes = async (lat: number, lon: number): Promise<PrayerTimes> => {
  try {
    const res = await fetch(`https://api.aladhan.com/v1/timings?latitude=${lat}&longitude=${lon}&method=2`);
    if (!res.ok) throw new Error(`Prayer API error: ${res.status}`);
    const data = await res.json();
    if (!data.data || !data.data.timings) throw new Error("Prayer API: timings missing");
    return data.data.timings;
  } catch (err) {
    console.error("fetchPrayerTimes failed:", err);
    return fallback;
  }
};

// Find current prayer
const getCurrentPrayer = (times: PrayerTimes): string => {
  const now = new Date();
  const currentTime = now.getHours() * 60 + now.getMinutes();

  const prayers = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
  const prayerTimes = prayers.map(prayer => {
    const [hourMin, meridian] = times[prayer].split(' ');
    let [h, m] = hourMin.split(':').map(Number);
    if (meridian === 'PM' && h !== 12) h += 12;
    if (meridian === 'AM' && h === 12) h = 0;
    return { name: prayer, time: h * 60 + m };
  });

  let currentPrayer = 'Isha';
  for (let i = 0; i < prayerTimes.length; i++) {
    if (currentTime >= prayerTimes[i].time) {
      currentPrayer = prayerTimes[i].name;
    } else {
      break;
    }
  }
  return currentPrayer;
};

// Get next prayer info
const getNextPrayerInfo = (times: PrayerTimes, currentPrayer: string): string => {
  const prayers = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
  const currentIndex = prayers.indexOf(currentPrayer);
  const nextPrayer = prayers[(currentIndex + 1) % prayers.length];

  const now = new Date();
  const [hourMin, meridian] = times[nextPrayer].split(' ');
  let [h, m] = hourMin.split(':').map(Number);
  if (meridian === 'PM' && h !== 12) h += 12;
  if (meridian === 'AM' && h === 12) h = 0;

  const nextTime = new Date();
  nextTime.setHours(h, m, 0, 0);
  if (nextTime <= now) nextTime.setDate(nextTime.getDate() + 1);

const diffMs = +nextTime - +now;
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  const mins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));

  return `Next prayer in ${hours}h ${mins}m`;
};

const getPrayerConfig = (name: string) => {
  return {
    Fajr: {
      icon: <FontAwesomeIcon icon={faCloudMoon} />,
      name: "Fajr"
    },
    Dhuhr: {
      icon: <FontAwesomeIcon icon={faSun} />,
      name: "Dhuhr"
    },
    Asr: {
      icon: <FontAwesomeIcon icon={faCloudSun} />,
      name: "Asr"
    },
    Maghrib: {
      icon: <FontAwesomeIcon icon={faSun} />,
      name: "Maghrib"
    },
    Isha: {
      icon: <FontAwesomeIcon icon={faMoon} />,
      name: "Isha"
    }
  }[name];
};



function App() {
  const { times, location, setTimes, setLocation } = usePrayerStore();
  const [currentPrayer, setCurrentPrayer] = useState('Isha');
  const [loading, setLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState(new Date());


  
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);


  useEffect(() => {
  const midnightUpdater = setInterval(() => {
    const now = new Date();
    if (now.getHours() === 1 && now.getMinutes() === 0) {
      (async () => {
        try {
const pos = await getLocation() as GeolocationPosition;
          const lat = pos.coords.latitude;
          const lon = pos.coords.longitude;
          const loc = await reverseGeocode(lat, lon);
          setLocation(loc);
          const timings = await fetchPrayerTimes(lat, lon);
          setTimes(timings);
          setCurrentPrayer(getCurrentPrayer(timings));
        } catch (err) {
          console.log("Midnight update failed", err);
        }
      })();
    }
  }, 60000); // every minute

  return () => clearInterval(midnightUpdater);
}, []);
useEffect(() => {
  const refreshInterval = setInterval(async () => {
    try {
const pos = await getLocation() as GeolocationPosition;
      const lat = pos.coords.latitude;
      const lon = pos.coords.longitude;
      const loc = await reverseGeocode(lat, lon);
      setLocation(loc);
      const timings = await fetchPrayerTimes(lat, lon);
      setTimes(timings);
      setCurrentPrayer(getCurrentPrayer(timings));
    } catch {
      console.log("Location refresh failed");
    }
  }, 30 * 60 * 1000); // every 30 minutes

  return () => clearInterval(refreshInterval);
}, []);


useEffect(() => {
  const load = async () => {
    try {
      setLoading(true);
const pos = await getLocation() as GeolocationPosition;
const lat = pos.coords.latitude;
      const lon = pos.coords.longitude;

      const loc = await reverseGeocode(lat, lon);
      setLocation(loc);

      const timings = await fetchPrayerTimes(lat, lon);
      setTimes(timings);
      setCurrentPrayer(getCurrentPrayer(timings));
    } catch (err) {
      console.error("Initial load failed:", err);
      setLocation("Gandhinagar, Guj");
      setTimes(fallback);
      setCurrentPrayer('Isha');
    } finally {
      setLoading(false);
    }
  };
  load();
}, [setTimes, setLocation]);

  useEffect(() => {
    if (times.Fajr) setCurrentPrayer(getCurrentPrayer(times));
  }, [times, currentTime]);

const prayerConfig = getPrayerConfig(currentPrayer) || { icon: null, name: '' };
  const nextPrayerInfo = getNextPrayerInfo(times, currentPrayer);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-100">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading prayer times...</p>
        </div>
      </div>
    );
  }
const getPrayerGradient = (prayer: string): string => {
  return {
    Fajr: 'from-blue-400 to-purple-300',        
    Dhuhr: 'from-orange-400 to-yellow-300',    
    Asr: 'from-emerald-700 to-green-200',      
    Maghrib: 'from-pink-400 to-orange-300',     
    Isha: 'from-indigo-700 to-purple-700'      
  }[prayer] || 'from-purple-600 to-purple-800'; 
};

  return (
    <div className="min-h-screen bg-gray-100">
    

      {/* Header */}
      <div className="bg-white px-4 py-3 flex justify-between items-center border-b">
        <div className="flex items-center gap-3">
  <img src="/logo.png" alt="Madrasa Logo" className="h-8 w-auto" />
</div>

        <div className="text-right">
          <div className="text-xs text-gray-500">Select location</div>
          <div className="text-purple-600 text-sm flex items-center gap-1">
            📍 {location}
          </div>
        </div>
      </div>

      {/* Main Prayer Card */}
      <div className="p-4">
<div className={`bg-gradient-to-br ${getPrayerGradient(currentPrayer)} rounded-2xl p-6 text-white relative overflow-hidden`}>
          {/* Header Row */}
          <div className="flex justify-between items-start mb-4">
            <div className="flex items-center gap-3">
              <div className="text-2xl">{prayerConfig.icon}</div>
              <div>
                <h2 className="text-2xl font-semibold">{prayerConfig.name}</h2>
                <p className="text-sm text-white/80">{nextPrayerInfo}</p>
              </div>
            </div>
            <div className="text-right">
              <div className="bg-white/20 px-3 py-1 rounded-full text-sm mb-2">Sunday</div>
            </div>
          </div>

          {/* Prayer Times Row */}
<div className="grid grid-cols-5 gap-2 mb-8 mt-6">
  {['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'].map((prayer) => {
const config = getPrayerConfig(prayer) || { icon: null, name: '' };
    return (
      <div key={prayer} className="text-center">
        <div className={`w-12 h-12 rounded-xl flex items-center justify-center mb-2 text-lg ${
          currentPrayer === prayer 
            ? ' text-white-600' 
            : 'text-white/20 '
        }`}>
          {config.icon}
        </div>
        <div className={`text-xs font-medium ${
          currentPrayer === prayer ? 'text-white' : 'text-white/70'
        }`}>
          {config.name}
        </div>
        <div className={`text-xs ${
          currentPrayer === prayer ? 'text-white font-bold' : 'text-white/60'
        }`}>
          {times[prayer]}
        </div>
      </div>
    );
  })}
</div>


          {/* Progress Arc */}
          <div className="flex justify-center">
            <svg width="200" height="100" viewBox="0 0 200 100" className="mb-4">
              {/* Background Arc */}
              <path
                d="M 20 80 A 80 80 0 0 1 180 80"
                fill="none"
                stroke="rgba(255,255,255,0.3)"
                strokeWidth="8"
                strokeLinecap="round"
              />
              {/* Progress Segments */}
              {[0, 1, 2, 3, 4].map((segment) => {
                const isActive = segment <= ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'].indexOf(currentPrayer);
                const startAngle = Math.PI + (segment * Math.PI / 5);
                const endAngle = Math.PI + ((segment + 1) * Math.PI / 5);
                
                const startX = 100 + 80 * Math.cos(startAngle);
                const startY = 80 + 80 * Math.sin(startAngle);
                const endX = 100 + 80 * Math.cos(endAngle);
                const endY = 80 + 80 * Math.sin(endAngle);
                
                return (
                  <path
                    key={segment}
                    d={`M ${startX} ${startY} A 80 80 0 0 1 ${endX} ${endY}`}
                    fill="none"
                    stroke={isActive ? "white" : "rgba(255,255,255,0.3)"}
                    strokeWidth="8"
                    strokeLinecap="round"
                  />
                );
              })}
            </svg>
          </div>
        </div>
      </div>

    {/* Bottom Navigation */}
      <div className="fixed bottom-0 left-1/2 transform -translate-x-1/2 w-full max-w-md bg-white border-t border-gray-100 px-4 py-3">
        <div className="flex justify-around items-center">
          {/* Home */}
          <div className="flex flex-col items-center gap-1">
            <div className="w-6 h-6 flex items-center justify-center">
              <Home className="w-5 h-5 text-purple-600" />
            </div>
            <span className="text-xs text-purple-600 font-medium">Home</span>
          </div>

          {/* Quran */}
          <div className="flex flex-col items-center gap-1">
            <div className="w-6 h-6 flex items-center justify-center">
              <BookOpen className="w-5 h-5 text-gray-400" />
            </div>
            <span className="text-xs text-gray-400">Quran</span>
          </div>

          {/* Center Button - 4 dots */}
          <div className="flex flex-col items-center gap-1">
            <div className="w-10 h-10 bg-purple-600 rounded-full flex items-center justify-center shadow-lg">
              <div className="grid grid-cols-2 gap-1">
                <div className="w-1.5 h-1.5 bg-white rounded-full"></div>
                <div className="w-1.5 h-1.5 bg-white rounded-full"></div>
                <div className="w-1.5 h-1.5 bg-white rounded-full"></div>
                <div className="w-1.5 h-1.5 bg-white rounded-full"></div>
              </div>
            </div>
          </div>

          {/* Maktab */}
          <div className="flex flex-col items-center gap-1">
            <div className="w-6 h-6 flex items-center justify-center">
              <GraduationCap className="w-5 h-5 text-gray-400" />
            </div>
            <span className="text-xs text-gray-400">Maktab</span>
          </div>

          {/* Dua */}
          <div className="flex flex-col items-center gap-1">
            <div className="w-6 h-6 flex items-center justify-center">
              <svg className="w-5 h-5 text-gray-400" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M12 2L13.09 8.26L20 9L13.09 9.74L12 16L10.91 9.74L4 9L10.91 8.26L12 2Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/>
                <path d="M5 3L5.5 5.5L8 6L5.5 6.5L5 9L4.5 6.5L2 6L4.5 5.5L5 3Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/>
                <path d="M19 15L19.5 17.5L22 18L19.5 18.5L19 21L18.5 18.5L16 18L18.5 17.5L19 15Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/>
              </svg>
            </div>
            <span className="text-xs text-gray-400">Dua</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
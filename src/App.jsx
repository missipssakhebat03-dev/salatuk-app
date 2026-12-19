import { useState, useEffect, useCallback } from "react";
import Header from "./components/Header";
import Navbar from "./components/Navbar";
import AdBanner from "./components/AdBanner";
import IntroPage from "./components/IntroPage";
import HomePage from "./pages/HomePage";
import PrayerTimesPage from "./pages/PrayerTimesPage";
import TasbihPage from "./pages/TasbihPage";
import LiveBgPage, {
  LiveBackgroundCanvas,
  LIVE_BG_STORAGE_KEY,
  LIVE_BG_SPEED_KEY,
  LIVE_BG_MOTION_KEY,
} from "./pages/LiveBgPage";

const PRAYER_NAMES = {
  Fajr: "الفجر",
  Sunrise: "الشروق",
  Dhuhr: "الظهر",
  Asr: "العصر",
  Maghrib: "المغرب",
  Isha: "العشاء",
};

function safeGetStorage(key, fallback) {
  try {
    const val = localStorage.getItem(key);
    return val === null ? fallback : val;
  } catch {
    return fallback;
  }
}

function safeSetStorage(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // تجاهل أخطاء التخزين المحلي
  }
}

export default function App() {
  const [showIntro, setShowIntro] = useState(true);

  const [activeTab, setActiveTab] = useState(() =>
    safeGetStorage("salatuk_active_tab", "home")
  );

  const [liveBg, setLiveBg] = useState(() =>
    safeGetStorage(LIVE_BG_STORAGE_KEY, "emerald-corner-drops")
  );

  const [bgSpeed, setBgSpeed] = useState(() =>
    safeGetStorage(LIVE_BG_SPEED_KEY, "normal")
  );

  const [bgMotion, setBgMotion] = useState(
    () => safeGetStorage(LIVE_BG_MOTION_KEY, "1") === "1"
  );

  const [city, setCity] = useState(() =>
    safeGetStorage("salatuk_selected_city", "Makouda")
  );

  const [timings, setTimings] = useState(null);
  const [dates, setDates] = useState({ hijri: "", gregorian: "" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [nextPrayer, setNextPrayer] = useState({
    key: "",
    name: "",
    time: "",
    countdown: "--:--:--",
  });

  useEffect(() => {
    safeSetStorage("salatuk_active_tab", activeTab);
  }, [activeTab]);

  useEffect(() => {
    safeSetStorage(LIVE_BG_STORAGE_KEY, liveBg);
  }, [liveBg]);

  useEffect(() => {
    safeSetStorage(LIVE_BG_SPEED_KEY, bgSpeed);
  }, [bgSpeed]);

  useEffect(() => {
    safeSetStorage(LIVE_BG_MOTION_KEY, bgMotion ? "1" : "0");
  }, [bgMotion]);

  const applyAladhanData = useCallback((json, labelToSave) => {
    if (json?.code === 200 && json?.data?.timings) {
      setTimings(json.data.timings);
      setDates({
        hijri: `${json.data.date.hijri.day} ${json.data.date.hijri.month.ar} ${json.data.date.hijri.year}`,
        gregorian: json.data.date.readable,
      });
      if (labelToSave) {
        setCity(labelToSave);
        safeSetStorage("salatuk_selected_city", labelToSave);
      }
      setError("");
      return true;
    }
    return false;
  }, []);

  const fetchPrayerTimes = useCallback(
    async (targetInput) => {
      const cleanInput = String(targetInput || "").trim();
      if (!cleanInput) return;

      setLoading(true);
      setError("");

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);

      try {
        const parts = cleanInput
          .split(",")
          .map((p) => p.trim())
          .filter(Boolean);
        const cityPart = parts[0] || cleanInput;
        const countryPart = parts[1] || "";

        const isAlgeriaDefault =
          countryPart.toLowerCase() === "algeria" ||
          (!countryPart && cityPart.toLowerCase() === "makouda");

        const params = new URLSearchParams({ city: cityPart });
        if (countryPart) {
          params.set("country", countryPart);
        } else if (isAlgeriaDefault) {
          params.set("country", "Algeria");
        }
        if (isAlgeriaDefault) {
          params.set("method", "19");
        }

        const url = `https://api.aladhan.com/v1/timingsByCity?${params.toString()}`;
        const response = await fetch(url, { signal: controller.signal });
        const json = await response.json();

        if (!applyAladhanData(json, cleanInput)) {
          setError("تعذر جلب المواقيت، تأكد من اسم المدينة.");
        }
      } catch {
        setError("تحقق من اتصالك بالإنترنت.");
      } finally {
        clearTimeout(timeoutId);
        setLoading(false);
      }
    },
    [applyAladhanData]
  );

  const fetchPrayerTimesByCoords = useCallback(
    async (lat, lng, label) => {
      if (typeof lat !== "number" || typeof lng !== "number") return;

      setLoading(true);
      setError("");

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);

      try {
        const url = `https://api.aladhan.com/v1/timings?latitude=${encodeURIComponent(
          lat
        )}&longitude=${encodeURIComponent(lng)}`;
        const response = await fetch(url, { signal: controller.signal });
        const json = await response.json();

        const displayLabel =
          label || `${lat.toFixed(2)}°, ${lng.toFixed(2)}°`;

        if (!applyAladhanData(json, displayLabel)) {
          setError("تعذر جلب المواقيت لإحداثيات الموقع.");
        }
      } catch {
        setError("تحقق من اتصالك بالإنترنت.");
      } finally {
        clearTimeout(timeoutId);
        setLoading(false);
      }
    },
    [applyAladhanData]
  );

  useEffect(() => {
    fetchPrayerTimes(city);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!timings) return;

    const updateCountdown = () => {
      const now = new Date();
      let found = null;

      for (const key of ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"]) {
        const rawTime = timings[key] || "";
        const [h, m] = rawTime.split(" ")[0].split(":").map(Number);
        if (Number.isNaN(h) || Number.isNaN(m)) continue;

        const prayerDate = new Date();
        prayerDate.setHours(h, m, 0, 0);
        if (prayerDate > now) {
          found = { key, date: prayerDate };
          break;
        }
      }

      if (!found) {
        const rawFajr = timings["Fajr"] || "05:30";
        const [h, m] = rawFajr.split(" ")[0].split(":").map(Number);
        const tomorrowFajr = new Date();
        tomorrowFajr.setDate(tomorrowFajr.getDate() + 1);
        tomorrowFajr.setHours(h, m, 0, 0);
        found = { key: "Fajr", date: tomorrowFajr };
      }

      const diff = Math.max(0, found.date - now);
      const hrs = String(Math.floor(diff / 3600000)).padStart(2, "0");
      const mins = String(Math.floor((diff % 3600000) / 60000)).padStart(2, "0");
      const secs = String(Math.floor((diff % 60000) / 1000)).padStart(2, "0");

      setNextPrayer({
        key: found.key,
        name: PRAYER_NAMES[found.key],
        time: timings[found.key],
        countdown: `${hrs}:${mins}:${secs}`,
      });
    };

    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, [timings]);

  const handleSearch = (e) => {
    e?.preventDefault?.();
    fetchPrayerTimes(city);
  };

  const handleLocationSyncFromHome = useCallback(
    ({ lat, lng, label }) => {
      fetchPrayerTimesByCoords(lat, lng, label);
    },
    [fetchPrayerTimesByCoords]
  );

  return (
    <div
      dir="rtl"
      className="relative h-screen w-screen bg-slate-950 text-slate-100 overflow-hidden select-none"
    >
      {showIntro && (
        <IntroPage
          onFinish={() => setShowIntro(false)}
          city={city}
          loading={loading}
          hasTimings={Boolean(timings)}
          hasDates={Boolean(dates.hijri && dates.gregorian)}
          error={error}
          nextPrayerName={nextPrayer.name}
          nextPrayerCountdown={nextPrayer.countdown}
          onRetry={() => fetchPrayerTimes(city)}
        />
      )}

      {/* خلفية الظل الزمردي والنجوم البيضاء في كامل التطبيق */}
      <LiveBackgroundCanvas
        bgId={liveBg}
        speed={bgSpeed}
        motionEnabled={bgMotion}
      />

      <Header
        city={city}
        hijriDate={dates.hijri}
        gregorianDate={dates.gregorian}
      />

      <main className="relative z-10 h-full max-w-md mx-auto px-4 pt-16 pb-16 flex flex-col justify-between gap-1.5 overflow-hidden">
        <AdBanner label="إعلان علوي (Header Ad)" />

        <div className="flex-1 min-h-0 flex flex-col justify-center overflow-hidden">
          {activeTab === "home" && (
            <HomePage onLocationChange={handleLocationSyncFromHome} />
          )}

          {activeTab === "prayers" && (
            <PrayerTimesPage
              city={city}
              setCity={setCity}
              onSearch={handleSearch}
              onSelectCity={fetchPrayerTimes}
              nextPrayer={nextPrayer}
              loading={loading}
              error={error}
              timings={timings}
            />
          )}

          {activeTab === "tasbih" && <TasbihPage />}

          {activeTab === "live-bg" && (
            <LiveBgPage
              selectedBg={liveBg}
              onSelectBg={setLiveBg}
              speed={bgSpeed}
              onChangeSpeed={setBgSpeed}
              motionEnabled={bgMotion}
              onToggleMotion={setBgMotion}
            />
          )}
        </div>

        <AdBanner label="إعلان سفلي (Footer Ad)" />
      </main>

      <Navbar activeTab={activeTab} setActiveTab={setActiveTab} />
    </div>
  );
}
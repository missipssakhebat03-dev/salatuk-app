import React, { useEffect, useState } from "react";

const SADAQA_AYAT = [
  {
    verse: "﴿ وَمَا تُنفِقُوا مِنْ خَيْرٍ فَإِنَّ اللَّهَ بِهِ عَلِيمٌ ﴾",
    ref: "سورة البقرة • ٢٧٣",
  },
  {
    verse: "﴿ مَّثَلُ الَّذِينَ يُنفِقُونَ أَمْوَالَهُمْ فِي سَبِيلِ اللَّهِ كَمَثَلِ حَبَّةٍ أَنبَتَتْ سَبْعَ سَنَابِلَ ﴾",
    ref: "سورة البقرة • ٢٦١",
  },
  {
    verse: "﴿ وَمَا أَنفَقْتُم مِّن شَيْءٍ فَهُوَ يُخْلِفُهُ ۖ وَهُوَ خَيْرُ الرَّازِقِينَ ﴾",
    ref: "سورة سبأ • ٣٩",
  },
];

export default function SadaqaModal({ open, onClose }) {
  const [statusMessage, setStatusMessage] = useState("");
  const [isShowingAd, setIsShowingAd] = useState(false);
  const [rewardUnlocked, setRewardUnlocked] = useState(false);
  const [selectedAyahIndex, setSelectedAyahIndex] = useState(0);

  useEffect(() => {
    if (!open) return;

    setStatusMessage("");
    setRewardUnlocked(false);
    setIsShowingAd(false);
    setSelectedAyahIndex((prev) => (prev + 1) % SADAQA_AYAT.length);

    const nativeBridge = window.SalatukNative;
    if (nativeBridge && typeof nativeBridge.setBannerVisible === "function") {
      nativeBridge.setBannerVisible(false);
    }
    if (nativeBridge && typeof nativeBridge.loadRewardedAd === "function") {
      nativeBridge.loadRewardedAd();
    }

    const handleRewardedEvent = (event) => {
      const detail = event?.detail || {};
      if (detail.status === "closed") {
        setIsShowingAd(false);
        if (detail.rewarded) {
          setRewardUnlocked(true);
          setStatusMessage("جزاك الله خيراً! هذه آية مباركة هدية لمشاركتك الصدقة.");
        } else {
          setStatusMessage("لم يكتمل الإعلان بعد — لا عليك، يمكنك المحاولة أو الإغلاق في أي وقت.");
        }
      } else if (detail.status === "failed" || detail.status === "unavailable") {
        setIsShowingAd(false);
        setStatusMessage("الإعلان غير متاح الآن، يمكنك المحاولة لاحقاً أو الإغلاق دون أي حرج.");
      }
    };

    window.addEventListener("salatuk:rewardedAd", handleRewardedEvent);

    return () => {
      window.removeEventListener("salatuk:rewardedAd", handleRewardedEvent);
      if (nativeBridge && typeof nativeBridge.setBannerVisible === "function") {
        nativeBridge.setBannerVisible(true);
      }
    };
  }, [open]);

  if (!open) return null;

  const handleWatchRewardedAd = () => {
    setStatusMessage("");
    setIsShowingAd(true);
    const nativeBridge = window.SalatukNative;
    if (nativeBridge && typeof nativeBridge.showRewardedAd === "function") {
      nativeBridge.showRewardedAd();
    } else {
      setIsShowingAd(false);
      setStatusMessage("مشغل الإعلانات متاح داخل تطبيق أندرويد.");
    }
  };

  const currentAyah = SADAQA_AYAT[selectedAyahIndex];

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="صدقة ودعم التطبيق"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "18px",
        backgroundColor: "rgba(2, 6, 23, 0.72)",
        backdropFilter: "blur(6px)",
      }}
    >
      <div
        style={{
          position: "relative",
          width: "100%",
          maxWidth: "372px",
          borderRadius: "22px",
          padding: "22px 18px 18px",
          background:
            "linear-gradient(165deg, rgba(6, 78, 59, 0.96) 0%, rgba(15, 23, 42, 0.98) 55%, rgba(2, 6, 23, 0.99) 100%)",
          border: "1px solid rgba(52, 211, 153, 0.28)",
          color: "#f8fafc",
          boxShadow: "0 24px 60px rgba(0, 0, 0, 0.55)",
          textAlign: "center",
        }}
      >
        <button
          type="button"
          aria-label="إغلاق"
          onClick={onClose}
          style={{
            position: "absolute",
            top: "12px",
            left: "12px",
            width: "32px",
            height: "32px",
            borderRadius: "999px",
            border: "1px solid rgba(148, 163, 184, 0.28)",
            backgroundColor: "rgba(15, 23, 42, 0.75)",
            color: "#e2e8f0",
            fontSize: "15px",
            fontWeight: "bold",
            lineHeight: 1,
            cursor: "pointer",
          }}
        >
          ✕
        </button>

        <div
          style={{
            display: "inline-block",
            padding: "4px 12px",
            borderRadius: "999px",
            fontSize: "11px",
            fontWeight: 600,
            color: "#6ee7b7",
            backgroundColor: "rgba(16, 185, 129, 0.14)",
            border: "1px solid rgba(52, 211, 153, 0.25)",
            marginBottom: "10px",
          }}
        >
          صدقة وحسنة بلا مقابل مالي
        </div>

        <h3 style={{ margin: "0 0 8px", fontSize: "19px", fontWeight: 700, color: "#ecfdf5" }}>
          ساهم في استمرار التطبيق
        </h3>

        <p
          style={{
            margin: "0 0 14px",
            fontSize: "13.5px",
            lineHeight: 1.65,
            color: "#cbd5e1",
          }}
        >
          لن تخسر شيئاً أبداً؛ مشاهدة إعلان قصير (حوالي ٣٠ ثانية) لا تكلفك مالاً، وتُعدّ خطوة طيبة وصدقة لدعم تطوير التطبيق واستمراره، وفي المقابل نهديك آيات كريمة لتقرأها وتتأملها.
        </p>

        {rewardUnlocked ? (
          <div
            style={{
              margin: "0 0 14px",
              padding: "14px 12px",
              borderRadius: "14px",
              backgroundColor: "rgba(16, 185, 129, 0.12)",
              border: "1px solid rgba(52, 211, 153, 0.35)",
            }}
          >
            <p
              style={{
                margin: "0 0 6px",
                fontSize: "16px",
                lineHeight: 1.8,
                fontWeight: 700,
                color: "#a7f3d0",
              }}
            >
              {currentAyah.verse}
            </p>
            <div style={{ fontSize: "11.5px", color: "#6ee7b7" }}>{currentAyah.ref}</div>
          </div>
        ) : (
          <div
            style={{
              margin: "0 0 14px",
              padding: "10px 12px",
              borderRadius: "12px",
              backgroundColor: "rgba(15, 23, 42, 0.65)",
              border: "1px dashed rgba(148, 163, 184, 0.25)",
              fontSize: "12.5px",
              color: "#94a3b8",
            }}
          >
            أكمل مشاهدة الإعلان لتحصل على آية قرآنية مباركة داخل هذه البطاقة.
          </div>
        )}

        {statusMessage ? (
          <p
            style={{
              margin: "0 0 14px",
              fontSize: "12.5px",
              lineHeight: 1.5,
              color: rewardUnlocked ? "#6ee7b7" : "#fcd34d",
            }}
          >
            {statusMessage}
          </p>
        ) : null}

        <div style={{ display: "flex", gap: "10px", justifyContent: "center" }}>
          <button
            type="button"
            disabled={isShowingAd}
            onClick={handleWatchRewardedAd}
            style={{
              flex: 1,
              padding: "11px 14px",
              borderRadius: "12px",
              border: "none",
              background: "linear-gradient(135deg, #10b981 0%, #059669 100%)",
              color: "#ffffff",
              fontSize: "13.5px",
              fontWeight: 700,
              cursor: isShowingAd ? "default" : "pointer",
              opacity: isShowingAd ? 0.7 : 1,
            }}
          >
            {isShowingAd ? "جاري تحميل/عرض الإعلان..." : "مشاهدة إعلان (٣٠ ث)"}
          </button>

          <button
            type="button"
            onClick={onClose}
            style={{
              padding: "11px 14px",
              borderRadius: "12px",
              border: "1px solid rgba(148, 163, 184, 0.3)",
              backgroundColor: "rgba(15, 23, 42, 0.7)",
              color: "#e2e8f0",
              fontSize: "13.5px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            تخطي
          </button>
        </div>
      </div>
    </div>
  );
}
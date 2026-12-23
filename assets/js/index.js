$(document).ready(function () {
  const audio = document.getElementById("radioAudio");
  let isPowerOn = false;
  let currentBand = "FM";
  let stations = [];
  let filteredStations = [];
  let currentIndex = 0;
  let audioCtx, staticSource, staticGain;
  const fallbackStations = [
    {
      name: "Bangladesh Betar Dhaka (693 AM)",
      url_resolved: "https://stream.zeno.fm/49y38x231zquv",
      tags: "news, talk, government, bangla",
      bitrate: 128,
    },
    {
      name: "Radio Foorti 88.0 FM",
      url_resolved: "https://stream.zeno.fm/f1e626142zquv",
      tags: "music, hits, bangla",
      bitrate: 128,
    },
    {
      name: "Radio Today 89.6 FM",
      url_resolved: "https://stream.zeno.fm/522s2d213zquv",
      tags: "music, news, bangla",
      bitrate: 128,
    },
    {
      name: "Radio Bhumi 92.8 FM",
      url_resolved: "https://stream.zeno.fm/0r0xa792kwzuv",
      tags: "music, folk, bangla",
      bitrate: 128,
    },
    {
      name: "ABC Radio 89.2 FM",
      url_resolved: "https://stream.zeno.fm/8k42g6871zquv",
      tags: "music, talk, hits",
      bitrate: 128,
    },
    {
      name: "Dhaka FM 90.4",
      url_resolved: "https://stream.zeno.fm/e5u325921zquv",
      tags: "music, entertainment, bangla",
      bitrate: 128,
    },
    {
      name: "Jago FM 94.4",
      url_resolved: "https://stream.zeno.fm/3f3585921zquv",
      tags: "music, youth, hits",
      bitrate: 128,
    },
    {
      name: "Peoples Radio 91.6 FM",
      url_resolved: "https://stream.zeno.fm/1s2d3f4g5h6uv",
      tags: "news, talk, bangla",
      bitrate: 128,
    },
  ];

  // Fetch Bangladeshi Channels from Radio Browser API
  function fetchBangladeshiStations() {
    $("#channelCount").text("Syncing API...");
    $.ajax({
      url: "https://de1.api.radio-browser.info/json/stations/bycountry/bangladesh?limit=150&order=clickcount&reverse=true&hidebroken=true",
      method: "GET",
      timeout: 8000,
      success: function (data) {
        if (Array.isArray(data) && data.length > 0) {
          const apiUrls = new Set(data.map((s) => s.url_resolved));
          const merged = [...data];
          fallbackStations.forEach((fb) => {
            if (!apiUrls.has(fb.url_resolved)) merged.push(fb);
          });
          stations = merged;
        } else {
          stations = fallbackStations;
        }
        finalizeStationList();
      },
      error: function () {
        console.warn("API unavailable, loading curated Bangladeshi stations.");
        stations = fallbackStations;
        finalizeStationList();
      },
    });
  }

  function finalizeStationList() {
    stations = stations.map((s, idx) => {
      const fmFreq = (
        88.0 +
        (idx / Math.max(stations.length - 1, 1)) * 20.0
      ).toFixed(1);
      const amFreq = Math.round(
        530 + (idx / Math.max(stations.length - 1, 1)) * 1070,
      );
      return { ...s, fmFreq, amFreq };
    });

    filteredStations = [...stations];
    $("#tunerSlider").attr("max", Math.max(stations.length - 1, 0));
    $("#channelCount").text(`${stations.length} Live Channels`);
    $("#totalBadge").text(stations.length);
    renderStationCards();
  }

  function renderStationCards() {
    const container = $("#stationListContainer");
    container.empty();

    if (filteredStations.length === 0) {
      container.html(
        '<div class="text-muted small">No stations match your search.</div>',
      );
      return;
    }

    filteredStations.forEach((station) => {
      const originalIndex = stations.indexOf(station);
      const isActive =
        originalIndex === currentIndex && isPowerOn ? "active" : "";
      const freqLabel =
        currentBand === "FM" ? `${station.fmFreq} FM` : `${station.amFreq} AM`;
      const tagText = station.tags
        ? station.tags.split(",").slice(0, 2).join(" • ")
        : "Bangla Radio";

      const card = $(`
                <div class="station-card ${isActive}" data-index="${originalIndex}">
                    <div class="d-flex justify-content-between align-items-center">
                        <span class="station-card-name" title="${station.name}">${station.name}</span>
                        <small class="text-warning ms-1">${freqLabel}</small>
                    </div>
                    <div class="station-card-tag text-truncate">${tagText}</div>
                </div>
            `);

      card.on("click", function () {
        const idx = $(this).data("index");
        if (!isPowerOn) {
          togglePower(true);
        }
        tuneToStation(idx);
      });

      container.append(card);
    });
  }

  function playStaticBurst(duration = 0.25) {
    try {
      if (!audioCtx)
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const bufferSize = audioCtx.sampleRate * duration;
      const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
      const output = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }
      staticSource = audioCtx.createBufferSource();
      staticSource.buffer = buffer;
      staticGain = audioCtx.createGain();
      staticGain.gain.setValueAtTime(0.08 * audio.volume, audioCtx.currentTime);
      staticGain.gain.exponentialRampToValueAtTime(
        0.001,
        audioCtx.currentTime + duration,
      );
      staticSource.connect(staticGain);
      staticGain.connect(audioCtx.destination);
      staticSource.start();
    } catch (e) {}
  }

  function tuneToStation(index) {
    if (!isPowerOn || stations.length === 0) return;
    currentIndex = (index + stations.length) % stations.length;
    const station = stations[currentIndex];

    $("#tunerSlider").val(currentIndex);
    updateNeedlePosition(currentIndex);

    const freqText =
      currentBand === "FM" ? `${station.fmFreq} MHz` : `${station.amFreq} kHz`;
    $("#freqDisplay").text(freqText);
    $("#stationName").text(station.name);
    $("#stationMeta").text(
      `Tuning... | Bitrate: ${station.bitrate || 128} kbps`,
    );
    updateSignalBars(2);

    playStaticBurst(0.28);

    audio.src = station.url_resolved;
    audio
      .play()
      .then(() => {
        $("#stationMeta").text(
          `ON AIR • ${station.tags ? station.tags.split(",")[0].toUpperCase() : "BANGLADESH"}`,
        );
        $("#speakerCone").addClass("vibrating");
        updateSignalBars(5);
      })
      .catch(() => {
        $("#stationMeta").text("Stream busy or offline • Try next channel");
        $("#speakerCone").removeClass("vibrating");
        updateSignalBars(1);
      });

    $(".station-card").removeClass("active");
    $(`.station-card[data-index="${currentIndex}"]`).addClass("active");
  }

  function updateNeedlePosition(index) {
    const containerWidth = $(".analog-scale-container").width() - 34;
    const pct = stations.length > 1 ? index / (stations.length - 1) : 0;
    const leftPx = 28 + pct * Math.max(containerWidth, 0);
    $("#tuningNeedle").css("left", `${leftPx}px`);
  }

  function updateSignalBars(level) {
    $(".signal-meter .bar").removeClass("active");
    for (let i = 1; i <= level; i++) {
      $(`#sig${i}`).addClass("active");
    }
  }

  function togglePower(forceState) {
    isPowerOn = typeof forceState === "boolean" ? forceState : !isPowerOn;

    if (isPowerOn) {
      $("#powerBtn").addClass("active");
      $("#powerLed").removeClass("off").addClass("on");
      $("#dialGlass").addClass("lit");
      $("#tunerSlider, #prevBtn, #nextBtn").prop("disabled", false);
      audio.volume = parseFloat($("#volumeSlider").val());
      tuneToStation(currentIndex);
    } else {
      $("#powerBtn").removeClass("active");
      $("#powerLed").removeClass("on").addClass("off");
      $("#dialGlass").removeClass("lit");
      $("#tunerSlider, #prevBtn, #nextBtn").prop("disabled", true);
      $("#speakerCone").removeClass("vibrating");
      $("#stationName").text("POWER OFF");
      $("#stationMeta").text("Turn power switch ON to tune");
      updateSignalBars(0);
      audio.pause();
      audio.src = "";
      $(".station-card").removeClass("active");
    }
  }

  $("#powerBtn").on("click", () => togglePower());

  $("#bandBtn").on("click", function () {
    currentBand = currentBand === "FM" ? "AM" : "FM";
    $("#bandText").text(currentBand);
    if (isPowerOn && stations[currentIndex]) {
      const st = stations[currentIndex];
      $("#freqDisplay").text(
        currentBand === "FM" ? `${st.fmFreq} MHz` : `${st.amFreq} kHz`,
      );
    }
    renderStationCards();
  });

  $("#tunerSlider")
    .on("input", function () {
      const val = parseInt($(this).val());
      updateNeedlePosition(val);
      if (stations[val]) {
        const st = stations[val];
        $("#freqDisplay").text(
          currentBand === "FM" ? `${st.fmFreq} MHz` : `${st.amFreq} kHz`,
        );
        $("#stationName").text(st.name);
      }
    })
    .on("change", function () {
      tuneToStation(parseInt($(this).val()));
    });

  $("#prevBtn").on("click", () => tuneToStation(currentIndex - 1));
  $("#nextBtn").on("click", () => tuneToStation(currentIndex + 1));
  $("#refreshBtn").on("click", () => fetchBangladeshiStations());

  $("#volumeSlider").on("input", function () {
    const vol = parseFloat($(this).val());
    audio.volume = vol;
    $("#volPercent").text(`${Math.round(vol * 100)}%`);
    const deg = -130 + vol * 260;
    $("#volumeKnob").css("transform", `rotate(${deg}deg)`);
  });

  function applyFilters() {
    const query = $("#stationSearch").val().toLowerCase().trim();
    const tag = $("#tagFilter").val().toLowerCase();

    filteredStations = stations.filter((s) => {
      const matchesName =
        s.name.toLowerCase().includes(query) ||
        (s.tags && s.tags.toLowerCase().includes(query));
      const matchesTag = !tag || (s.tags && s.tags.toLowerCase().includes(tag));
      return matchesName && matchesTag;
    });
    renderStationCards();
  }

  $("#stationSearch").on("keyup", applyFilters);
  $("#tagFilter").on("change", applyFilters);
  $(window).on("resize", () => updateNeedlePosition(currentIndex));

  audio.volume = 0.7;
  fetchBangladeshiStations();
});

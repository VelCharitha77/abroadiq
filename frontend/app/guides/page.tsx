"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Headphones,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  FileText,
  Loader2,
} from "lucide-react";
import { generateCityGuide, getDestinations, getCityGuideAudioUrl } from "@/lib/api";
import type { Destination, CityGuideResult } from "@/lib/types";
import { countryFlag } from "@/lib/utils";

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5] as const;
const WAVEFORM_BAR_COUNT = 32;

function formatTime(seconds: number): string {
  if (!isFinite(seconds) || seconds < 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default function GuidesPage() {
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [loadingDestinations, setLoadingDestinations] = useState(true);
  const [activeSlug, setActiveSlug] = useState<string | null>(null);
  const [generating, setGenerating] = useState<string | null>(null);
  const [guideResult, setGuideResult] = useState<CityGuideResult | null>(null);
  const [showTranscript, setShowTranscript] = useState(false);

  // Audio state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);

  // Fetch destinations
  useEffect(() => {
    (async () => {
      try {
        const data = await getDestinations({ limit: 20 });
        setDestinations(data);
      } catch (err) {
        console.error("Failed to load destinations:", err);
      } finally {
        setLoadingDestinations(false);
      }
    })();
  }, []);

  // Audio event listeners
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTimeUpdate = () => setCurrentTime(audio.currentTime);
    const onDurationChange = () => setDuration(audio.duration);
    const onEnded = () => setIsPlaying(false);
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);

    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("durationchange", onDurationChange);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);

    return () => {
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("durationchange", onDurationChange);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
    };
  }, [activeSlug]);

  const handleGenerate = useCallback(async (slug: string) => {
    setGenerating(slug);
    setGuideResult(null);
    setShowTranscript(false);
    setCurrentTime(0);
    setDuration(0);
    setIsPlaying(false);

    try {
      const result = await generateCityGuide(slug);
      setGuideResult(result);
      setActiveSlug(slug);

      // Set audio source
      if (audioRef.current) {
        audioRef.current.src = getCityGuideAudioUrl(slug, result.voice_id);
        audioRef.current.playbackRate = playbackSpeed;
        audioRef.current.load();
      }
    } catch (err) {
      console.error("Failed to generate guide:", err);
    } finally {
      setGenerating(null);
    }
  }, [playbackSpeed]);

  const togglePlayPause = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
    } else {
      audio.play();
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const audio = audioRef.current;
    if (!audio) return;
    const time = parseFloat(e.target.value);
    audio.currentTime = time;
    setCurrentTime(time);
  };

  const handleSkip = (seconds: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = Math.max(0, Math.min(audio.currentTime + seconds, duration));
  };

  const handleSpeedChange = (speed: number) => {
    setPlaybackSpeed(speed);
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  };

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;

  const activeDestination = destinations.find((d) => d.slug === activeSlug);

  return (
    <div className="space-y-8">
      {/* Hidden audio element */}
      <audio ref={audioRef} preload="metadata" />

      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <h1 className="section-title mb-2 flex items-center gap-3">
          <Headphones className="text-terracotta-400" size={28} />
          Audio City Guides
        </h1>
        <p className="body-text">
          AI-generated audio guides for your study abroad destinations.
        </p>
      </motion.div>

      {/* Audio player */}
      <AnimatePresence>
        {activeSlug && guideResult && (
          <motion.div
            initial={{ opacity: 0, y: -8, height: 0 }}
            animate={{ opacity: 1, y: 0, height: "auto" }}
            exit={{ opacity: 0, y: -8, height: 0 }}
            className="postcard-card p-6 space-y-5 overflow-hidden"
          >
            {/* Now playing header */}
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-terracotta-400 flex items-center justify-center flex-shrink-0">
                <Volume2 size={18} className="text-white" />
              </div>
              <div>
                <p className="text-xs font-mono text-sand-400 dark:text-charcoal-50 uppercase tracking-wider">
                  Now Playing
                </p>
                <p className="font-display text-lg font-semibold text-forest-500 dark:text-cream">
                  {activeDestination
                    ? `${countryFlag(activeDestination.country)} ${activeDestination.city}, ${activeDestination.country}`
                    : activeSlug}
                </p>
              </div>
            </div>

            {/* Waveform visualization */}
            <div className="flex items-end justify-center gap-[3px] h-12">
              {Array.from({ length: WAVEFORM_BAR_COUNT }).map((_, i) => {
                const waveHeight = 8 + Math.sin(i * 0.7 + currentTime * 2) * 12 + Math.random() * 4;
                return (
                  <div
                    key={i}
                    className={`w-1.5 rounded-full transition-all duration-150 ${
                      isPlaying ? "bg-terracotta-400" : "bg-sand-300 dark:bg-charcoal-50"
                    }`}
                    style={{
                      height: isPlaying ? `${waveHeight}px` : "4px",
                      opacity: isPlaying
                        ? i / WAVEFORM_BAR_COUNT <= progress / 100
                          ? 1
                          : 0.4
                        : 0.5,
                    }}
                  />
                );
              })}
            </div>

            {/* Progress bar */}
            <div className="space-y-1">
              <input
                type="range"
                min={0}
                max={duration || 0}
                step={0.1}
                value={currentTime}
                onChange={handleSeek}
                className="w-full h-2 bg-sand-200 dark:bg-charcoal-50 rounded-full appearance-none cursor-pointer
                           [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4
                           [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-terracotta-400
                           [&::-webkit-slider-thumb]:shadow-md [&::-webkit-slider-thumb]:cursor-pointer"
              />
              <div className="flex justify-between text-xs font-mono text-sand-400 dark:text-charcoal-50">
                <span>{formatTime(currentTime)}</span>
                <span>{formatTime(duration)}</span>
              </div>
            </div>

            {/* Controls */}
            <div className="flex items-center justify-center gap-4">
              <button
                onClick={() => handleSkip(-10)}
                className="btn-ghost p-2"
                aria-label="Skip back 10s"
              >
                <SkipBack size={20} />
              </button>
              <button
                onClick={togglePlayPause}
                className="w-14 h-14 rounded-full bg-terracotta-400 hover:bg-terracotta-500 text-white flex items-center justify-center shadow-lg transition-all duration-200"
                aria-label={isPlaying ? "Pause" : "Play"}
              >
                {isPlaying ? <Pause size={24} /> : <Play size={24} className="ml-1" />}
              </button>
              <button
                onClick={() => handleSkip(10)}
                className="btn-ghost p-2"
                aria-label="Skip forward 10s"
              >
                <SkipForward size={20} />
              </button>
            </div>

            {/* Speed buttons */}
            <div className="flex items-center justify-center gap-2">
              <span className="text-xs font-mono text-sand-400 dark:text-charcoal-50 mr-2">
                Speed
              </span>
              {SPEED_OPTIONS.map((speed) => (
                <button
                  key={speed}
                  onClick={() => handleSpeedChange(speed)}
                  className={`px-3 py-1 rounded-full text-xs font-mono transition-all duration-200 ${
                    playbackSpeed === speed
                      ? "bg-terracotta-400 text-white font-semibold"
                      : "bg-sand-100 dark:bg-charcoal-200 text-forest-400 dark:text-sand-300 hover:bg-sand-200 dark:hover:bg-charcoal-100"
                  }`}
                >
                  {speed}x
                </button>
              ))}
            </div>

            {/* Transcript toggle */}
            <div>
              <button
                onClick={() => setShowTranscript(!showTranscript)}
                className="btn-ghost text-sm flex items-center gap-2"
              >
                <FileText size={16} />
                {showTranscript ? "Hide Transcript" : "Show Transcript"}
              </button>
              <AnimatePresence>
                {showTranscript && guideResult.script && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="mt-3 p-4 bg-sand-50 dark:bg-charcoal-200 rounded-lg overflow-hidden"
                  >
                    <p className="body-text text-sm whitespace-pre-wrap leading-relaxed">
                      {guideResult.script}
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* City guide grid */}
      <div>
        <h2 className="font-display text-lg font-semibold text-forest-500 dark:text-cream mb-4">
          Available Destinations
        </h2>

        {loadingDestinations ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="postcard-card p-5 space-y-3">
                <div className="skeleton h-6 w-3/4" />
                <div className="skeleton h-4 w-1/2" />
                <div className="skeleton h-10 w-full rounded-lg" />
              </div>
            ))}
          </div>
        ) : destinations.length === 0 ? (
          <div className="text-center py-12">
            <Headphones size={48} className="mx-auto mb-4 text-sand-400" />
            <p className="body-text">No destinations available yet.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {destinations.map((dest, i) => {
              const isActive = activeSlug === dest.slug;
              const isGenerating = generating === dest.slug;

              return (
                <motion.div
                  key={dest.slug}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05, duration: 0.3 }}
                  className={`postcard-card p-5 space-y-3 ${
                    isActive ? "ring-2 ring-terracotta-400" : ""
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-2xl">{countryFlag(dest.country)}</span>
                    <div>
                      <p className="font-display text-base font-semibold text-forest-500 dark:text-cream">
                        {dest.city}
                      </p>
                      <p className="text-xs font-body text-sand-500 dark:text-sand-300">
                        {dest.country}
                      </p>
                    </div>
                  </div>

                  {isActive && guideResult ? (
                    <button
                      onClick={togglePlayPause}
                      className="btn-primary w-full py-2.5"
                    >
                      {isPlaying ? (
                        <>
                          <Pause size={16} /> Pause
                        </>
                      ) : (
                        <>
                          <Play size={16} /> Play
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      onClick={() => handleGenerate(dest.slug)}
                      disabled={isGenerating}
                      className="btn-secondary w-full py-2.5 disabled:opacity-60"
                    >
                      {isGenerating ? (
                        <>
                          <Loader2 size={16} className="animate-spin" />
                          Generating...
                        </>
                      ) : (
                        <>
                          <Headphones size={16} />
                          Generate Guide
                        </>
                      )}
                    </button>
                  )}

                  {/* Mini waveform for active card */}
                  {isActive && isPlaying && (
                    <div className="flex items-end justify-center gap-[2px] h-4">
                      {Array.from({ length: 12 }).map((_, j) => (
                        <div
                          key={j}
                          className="waveform-bar w-1"
                          style={
                            {
                              "--wave-height": `${8 + Math.random() * 8}px`,
                              animationDelay: `${j * 0.1}s`,
                            } as React.CSSProperties
                          }
                        />
                      ))}
                    </div>
                  )}
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Global Browser Ambient Declarations
 * Single Source of Truth for third-party scripts attached to `window`
 * (PDF.js library and YouTube IFrame Player API).
 */
export {};

declare global {
  interface Window {
    pdfjsLib: any;
    YT: any;
    onYouTubeIframeAPIReady: () => void;
  }
}

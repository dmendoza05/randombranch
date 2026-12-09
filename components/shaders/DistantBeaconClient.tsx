"use client";

import dynamic from "next/dynamic";
import { WAITS_FOR_SHADER } from "@/components/preload";

// Load the WebGPU shader only in the browser, after the page's text has painted.
const DistantBeacon = dynamic(() => import("./DistantBeacon"), { ssr: false });

export default function DistantBeaconClient({ className }: { className?: string }) {
  // The wrapper is server-rendered, so the Preloader knows to wait for the shader.
  return (
    <div className={className} {...{ [WAITS_FOR_SHADER]: "" }}>
      <DistantBeacon className="h-full w-full" />
    </div>
  );
}

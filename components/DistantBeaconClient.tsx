"use client";

import dynamic from "next/dynamic";

// Load the WebGPU shader only in the browser, after the page's text has painted.
const DistantBeacon = dynamic(() => import("./DistantBeacon"), { ssr: false });

export default function DistantBeaconClient({ className }: { className?: string }) {
  return <DistantBeacon className={className} />;
}

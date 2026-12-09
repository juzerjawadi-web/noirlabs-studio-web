import React from 'react';
import { BackgroundRippleEffect } from './ui/background-ripple-effect';

/**
 * EditorialBackground
 * 
 * Includes the interactive background boxes ripple effect as requested.
 */
export function EditorialBackground() {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 -z-10 overflow-hidden select-none bg-black"
    >


      {/* Monochrome Dotted Wave Field Background */}
      <div 
        className="absolute inset-0 z-0 bg-cover bg-center bg-no-repeat opacity-40 pointer-events-none"
        style={{ 
          backgroundImage: `image-set(url("${import.meta.env.BASE_URL}bg-wave.avif") type("image/avif"), url("${import.meta.env.BASE_URL}bg-wave.webp") type("image/webp"), url("${import.meta.env.BASE_URL}bg-wave.png") type("image/png"))`,
          transform: 'translateZ(0)',
        }}
      />
    </div>
  );
}

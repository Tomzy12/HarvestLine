import React, { useState } from 'react';
import { Sprout, Wheat, Apple, Package, Droplets, Fish } from 'lucide-react';
import { PRODUCE_IMAGES } from '../data/starterListings';
import type { ProduceCategory } from '../types/marketplace';

interface ProduceVisualProps {
  imageKey: string;
  title: string;
  category: ProduceCategory;
  shortcode: string;
  lowBandwidth: boolean;
  aspectClass?: string;
}

function getCategoryTone(category: ProduceCategory): {
  bg: string;
  fg: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  switch (category) {
    case 'Vegetables':
      return { bg: 'bg-[#EEF5EE]', fg: 'text-[#1B6B3A]', Icon: Sprout };
    case 'Grains':
      return { bg: 'bg-[#F5F2E8]', fg: 'text-[#6B5416]', Icon: Wheat };
    case 'Fruits':
      return { bg: 'bg-[#EDF5F0]', fg: 'text-[#1B6B3A]', Icon: Apple };
    case 'Dairy & Eggs':
      return { bg: 'bg-[#EDF2F7]', fg: 'text-[#284B63]', Icon: Droplets };
    case 'Fish & Seafood':
      return { bg: 'bg-[#EAF3F6]', fg: 'text-[#0F5257]', Icon: Fish };
    default:
      return { bg: 'bg-[#F1F4EF]', fg: 'text-[#334E3C]', Icon: Package };
  }
}

export const ProduceVisual: React.FC<ProduceVisualProps> = ({
  imageKey,
  title,
  category,
  shortcode,
  lowBandwidth,
  aspectClass = 'aspect-[4/3]',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const src = PRODUCE_IMAGES[imageKey];
  const tone = getCategoryTone(category);
  const Icon = tone.Icon;

  if (lowBandwidth || !src || imgFailed) {
    return (
      <div
        className={`${aspectClass} w-full ${tone.bg} flex flex-col items-center justify-center p-4 text-center select-none`}
      >
        <Icon className={`w-8 h-8 ${tone.fg} mb-2`} />
        <span className="font-mono text-xs font-semibold tracking-wider text-[#14281D]">
          SMS {shortcode}
        </span>
        <span className="mt-1 text-xs text-[#4B5B51] line-clamp-1 max-w-[90%]">
          {category}
        </span>
      </div>
    );
  }

  return (
    <div className={`${aspectClass} w-full bg-[#EDF2EC] overflow-hidden`}>
      <img
        src={src}
        alt={title}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
      />
    </div>
  );
};

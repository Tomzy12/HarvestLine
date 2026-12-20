import React, { useState } from 'react';
import {
  Clock,
  CheckCircle2,
  Package,
  Truck,
  Home,
  XCircle,
  Copy,
  MapPin,
  WifiOff,
  AlertTriangle,
} from 'lucide-react';
import type { OrderStatus, ProduceOrder } from '../types/marketplace';

interface OrderTrackingTimelineProps {
  order: ProduceOrder;
  compact?: boolean;
}

const MILESTONES: Array<{
  key: Exclude<OrderStatus, 'cancelled' | 'disputed'>;
  label: string;
  sublabel: string;
}> = [
  { key: 'pending', label: 'Placed', sublabel: 'Order received' },
  { key: 'confirmed', label: 'Confirmed', sublabel: 'Grower accepted' },
  { key: 'packed', label: 'Packed', sublabel: 'Graded at farm' },
  { key: 'in_transit', label: 'In Transit', sublabel: 'Rider on route' },
  { key: 'delivered', label: 'Delivered', sublabel: 'Receipt ready' },
];

const STAGE_ORDER: Record<Exclude<OrderStatus, 'cancelled' | 'disputed'>, number> = {
  pending: 0,
  confirmed: 1,
  packed: 2,
  in_transit: 3,
  delivered: 4,
};

function getNextStepGuidance(order: ProduceOrder): string {
  if (order.isOfflineQueued) {
    return 'Stored safely on this device. Connect to the internet and sync from SMS Desk to dispatch.';
  }
  switch (order.status) {
    case 'pending':
      return `Awaiting confirmation from ${order.farmName}.`;
    case 'confirmed':
      return `${order.farmName} has accepted your order and is preparing your harvest.`;
    case 'packed':
      return `Produce is packed and awaiting rider hand-off for ${order.deliveryMode}.`;
    case 'in_transit':
      return order.deliveryNote
        ? `On route (${order.deliveryNote}). Dispatch receipt HL-RCP-${order.orderCode} is ready.`
        : `Dispatched via ${order.deliveryMode} toward ${order.deliveryLandmark}.`;
    case 'delivered':
      return `Delivery completed and verified. Official receipt HL-RCP-${order.orderCode} is unlocked.`;
    case 'disputed':
      return order.deliveryNote
        ? `Delivery flagged for review: ${order.deliveryNote}`
        : 'Delivery flagged under dispute review. Completion and receipts are paused until resolved.';
    case 'cancelled':
      return 'This order was cancelled before dispatch.';
  }
}

function StageIcon({
  stage,
  className,
}: {
  stage: Exclude<OrderStatus, 'cancelled' | 'disputed'>;
  className?: string;
}) {
  switch (stage) {
    case 'pending':
      return <Clock className={className} />;
    case 'confirmed':
      return <CheckCircle2 className={className} />;
    case 'packed':
      return <Package className={className} />;
    case 'in_transit':
      return <Truck className={className} />;
    case 'delivered':
      return <Home className={className} />;
  }
}

export const OrderTrackingTimeline: React.FC<OrderTrackingTimelineProps> = ({
  order,
  compact = false,
}) => {
  const [copiedTracking, setCopiedTracking] = useState(false);

  const isCancelled = order.status === 'cancelled';
  const isDisputed = order.status === 'disputed';
  const activeIndex =
    order.status === 'cancelled' || order.status === 'disputed'
      ? -1
      : STAGE_ORDER[order.status];
  const updatedMs = order.updatedAtMs || order.createdAtMs;
  const formattedUpdate = updatedMs
    ? new Date(updatedMs).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'Just now';

  const handleCopySummary = async () => {
    const line = `HarvestLine Tracking ${order.orderCode}: ${order.status
      .replace('_', ' ')
      .toUpperCase()} | ${order.deliveryMode} -> ${order.deliveryLandmark}${
      order.deliveryNote ? ` | Update: ${order.deliveryNote}` : ''
    }`;
    try {
      await navigator.clipboard.writeText(line);
      setCopiedTracking(true);
      setTimeout(() => setCopiedTracking(false), 2200);
    } catch {
      setCopiedTracking(false);
    }
  };

  return (
    <div className="bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 font-semibold text-[#14281D]">
          {isCancelled ? (
            <XCircle className="w-4 h-4 text-[#B42318]" />
          ) : isDisputed ? (
            <AlertTriangle className="w-4 h-4 text-[#B42318]" />
          ) : order.isOfflineQueued ? (
            <WifiOff className="w-4 h-4 text-[#7A4100]" />
          ) : (
            <Truck className="w-4 h-4 text-[#1B6B3A]" />
          )}
          <span>
            {isCancelled
              ? 'Order Cancelled'
              : isDisputed
                ? 'Delivery Disputed · Paused for Review'
                : order.isOfflineQueued
                  ? 'Queued Offline — Step 1 of 5'
                  : `Live Delivery Progress · Step ${activeIndex + 1} of 5`}
          </span>
        </div>

        <div className="flex items-center gap-3 text-[#526058]">
          <span className="tabular-nums">Updated {formattedUpdate}</span>
          <button
            type="button"
            onClick={() => void handleCopySummary()}
            className="font-semibold text-[#1B6B3A] hover:underline inline-flex items-center gap-1"
          >
            <Copy className="w-3 h-3" />
            <span>{copiedTracking ? 'Copied' : 'Copy Status'}</span>
          </button>
        </div>
      </div>

      {!isCancelled && !isDisputed && (
        <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
          {MILESTONES.map((step, index) => {
            const reached = index <= activeIndex;
            const current = index === activeIndex;
            return (
              <div key={step.key} className="space-y-1.5">
                <div
                  className={`h-1.5 rounded-full transition-colors ${
                    reached ? 'bg-[#1B6B3A]' : 'bg-[#DCE3DA]'
                  }`}
                />
                <div className="flex items-start gap-1">
                  <StageIcon
                    stage={step.key}
                    className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                      current
                        ? 'text-[#1B6B3A]'
                        : reached
                          ? 'text-[#14532D]'
                          : 'text-[#8A998E]'
                    }`}
                  />
                  <div className="min-w-0">
                    <p
                      className={`text-[11px] leading-tight truncate ${
                        current
                          ? 'font-bold text-[#14281D]'
                          : reached
                            ? 'font-semibold text-[#14532D]'
                            : 'font-medium text-[#6B7A70]'
                      }`}
                    >
                      {step.label}
                    </p>
                    {!compact && (
                      <p className="hidden sm:block text-[10px] text-[#526058] truncate">
                        {step.sublabel}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="bg-white border border-[#E4EAE2] rounded-lg px-3 py-2.5 text-xs space-y-1">
        <p className="text-[#14281D] font-medium leading-relaxed">
          {getNextStepGuidance(order)}
        </p>
        <p className="text-[#526058] flex items-start gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-[#1B6B3A] shrink-0 mt-0.5" />
          <span>
            {order.deliveryMode} — {order.deliveryLandmark}
          </span>
        </p>
      </div>
    </div>
  );
};

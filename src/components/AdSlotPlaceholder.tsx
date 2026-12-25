/**
 * Clean extension point for a future v2 ad slot (e.g. privacy-respecting banner or AdSense).
 * In v1, zero ads, trackers, or third-party scripts are rendered or loaded.
 */
export function AdSlotPlaceholder({ slotId: _slotId }: { slotId: string }) {
  void _slotId;
  return null;
}

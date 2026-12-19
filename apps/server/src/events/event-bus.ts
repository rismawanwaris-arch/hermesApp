import type { LiveEvent } from '@hermes-hub/shared';

export type EventListener = (event: LiveEvent) => void;

export class EventBus {
  private readonly listeners = new Set<EventListener>();

  emit(event: LiveEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // isolate listener errors
      }
    }
  }

  subscribe(listener: EventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

import { inject, Injectable } from '@angular/core';
import { toast } from '@spartan-ng/brain/sonner';
import { Preferences } from './preferences';
import { WorkspaceNotifications } from './workspace-notifications';

/**
 * Short feedback on the user's own action (saved, sent, failed). A failure
 * also stays in the notification popup under "To do"; its toast offers
 * "Details" to open that entry. Persistent page problems use a page alert.
 */
@Injectable({ providedIn: 'root' })
export class Toasts {
  private readonly notifications = inject(WorkspaceNotifications);
  private readonly t = inject(Preferences).t;

  success(message: string): void {
    toast.success(message);
  }

  info(message: string): void {
    toast.info(message);
  }

  error(message: string, detail = ''): void {
    const id = this.notifications.recordError(message, detail);
    toast.error(message, {
      description: detail || undefined,
      duration: 8000,
      action: {
        label: this.t()('notifyDetails'),
        onClick: () => this.notifications.open(id),
      },
    });
  }
}

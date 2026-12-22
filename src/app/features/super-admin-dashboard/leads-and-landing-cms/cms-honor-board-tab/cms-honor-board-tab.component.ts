import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  output,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IHonorBoardEntry } from '@core/models';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { CmsConfigAdminItem } from '../leads-and-landing-cms.models';
import {
  DEFAULT_HONOR_BOARD_TEMPLATE,
  createEmptyHonoree
} from '../cms-honor-board.defaults';
import { CmsHonoreeModalComponent } from '../cms-honoree-modal/cms-honoree-modal.component';

@Component({
  selector: 'app-cms-honor-board-tab',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent, CmsHonoreeModalComponent],
  templateUrl: './cms-honor-board-tab.component.html',
  styleUrl: './cms-honor-board-tab.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CmsHonorBoardTabComponent {
  readonly langService = inject(LangService);

  readonly cms = input.required<CmsConfigAdminItem>();

  readonly cmsChanged = output<CmsConfigAdminItem>();
  readonly toastTriggered = output<{ text: string; type: 'success' | 'warning' | 'error' }>();

  readonly isHonoreeModalOpen = signal<boolean>(false);
  readonly editingHonoreeIndex = signal<number | null>(null);
  readonly modalInitialHonoree = signal<IHonorBoardEntry | null>(null);

  updateField<K extends keyof CmsConfigAdminItem>(key: K, value: CmsConfigAdminItem[K]): void {
    this.cmsChanged.emit({
      ...this.cms(),
      [key]: value
    });
  }

  openAddHonoreeModal(): void {
    const nextRank = (this.cms().honorBoardList?.length || 0) + 1;
    this.editingHonoreeIndex.set(null);
    this.modalInitialHonoree.set(createEmptyHonoree(nextRank));
    this.isHonoreeModalOpen.set(true);
  }

  openEditHonoreeModal(index: number): void {
    const list = this.cms().honorBoardList || [];
    const item = list[index];
    if (!item) return;
    this.editingHonoreeIndex.set(index);
    this.modalInitialHonoree.set({ ...item });
    this.isHonoreeModalOpen.set(true);
  }

  closeHonoreeModal(): void {
    this.isHonoreeModalOpen.set(false);
    this.editingHonoreeIndex.set(null);
  }

  onHonoreeSaved(item: IHonorBoardEntry): void {
    const idx = this.editingHonoreeIndex();
    const currentList = [...(this.cms().honorBoardList || [])];
    if (idx !== null && idx >= 0 && idx < currentList.length) {
      currentList[idx] = item;
    } else {
      currentList.push(item);
    }
    this.updateField('honorBoardList', currentList);
    this.closeHonoreeModal();
    this.toastTriggered.emit({
      text: 'تم الحفظ. اضغطي "حفظ التعديلات" لنشرها.',
      type: 'success'
    });
  }

  deleteHonoree(index: number): void {
    if (!confirm('حذف هذا الطالب؟')) return;
    const currentList = (this.cms().honorBoardList || []).filter((_, i) => i !== index);
    const reindexed = currentList.map((h, i) => ({ ...h, rank: i + 1 }));
    this.updateField('honorBoardList', reindexed);
    this.toastTriggered.emit({ text: 'تم حذف الطالب.', type: 'warning' });
  }

  toggleHonoreeStatus(index: number): void {
    const currentList = [...(this.cms().honorBoardList || [])];
    if (!currentList[index]) return;
    currentList[index] = {
      ...currentList[index],
      is_active: currentList[index].is_active === false ? true : false
    };
    this.updateField('honorBoardList', currentList);
  }

  moveHonoree(index: number, delta: -1 | 1): void {
    const currentList = [...(this.cms().honorBoardList || [])];
    const target = index + delta;
    if (target < 0 || target >= currentList.length) return;
    const temp = currentList[index];
    currentList[index] = currentList[target];
    currentList[target] = temp;
    const reindexed = currentList.map((h, i) => ({ ...h, rank: i + 1 }));
    this.updateField('honorBoardList', reindexed);
  }

  populateDefaultHonorees(): void {
    if ((this.cms().honorBoardList || []).length > 0) {
      if (!confirm('استبدال لوحة الشرف بالنموذج الافتراضي؟')) return;
    }
    this.updateField(
      'honorBoardList',
      JSON.parse(JSON.stringify(DEFAULT_HONOR_BOARD_TEMPLATE))
    );
    this.toastTriggered.emit({ text: 'تم تحميل النموذج', type: 'success' });
  }
}

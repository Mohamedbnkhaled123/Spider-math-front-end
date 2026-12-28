import { ComponentFixture, DeferBlockState, TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient } from '@angular/common/http';
import { of } from 'rxjs';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CurriculumStudioComponent } from './curriculum-studio.component';
import { AssessmentAdminItem, UnitPackageAdminItem } from './curriculum-studio.models';
import { AiExtractionSessionService } from '../../../core/offline-db/ai-extraction-session.service';
import { AdminCurriculumCatalogService } from '../shared/admin-curriculum-catalog.service';
import { PublicDiscoveryService } from '../../../core/services/public-discovery.service';
import {
  buildCurriculumUiCards,
  resolveGulfStageGrades
} from '../../../shared/components/curriculum-selector-cards/curriculum-grade-resolver.util';
import { findGulfCountry } from '../../../core/constants/curriculum-tree.constant';

describe('CurriculumStudioComponent', () => {
  let component: CurriculumStudioComponent;
  let fixture: ComponentFixture<CurriculumStudioComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CurriculumStudioComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(CurriculumStudioComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('units', []);
    fixture.componentRef.setInput('selectedCurriculum', 'EGYPTIAN');
    fixture.componentRef.setInput('selectedGrade', 'SEC_3');
    fixture.componentRef.setInput('selectedTerm', 'TERM_1');
    fixture.detectChanges();
  });

  it('should create curriculum studio component', () => {
    expect(component).toBeTruthy();
  });

  it('should emit curriculumChange when changing curriculum', () => {
    spyOn(component.curriculumChange, 'emit');
    component.selectCurriculum('GULF');
    expect(component.curriculumChange.emit).toHaveBeenCalledWith('GULF');
  });

  it('should open and close unit creation modal', () => {
    expect(component.isUnitModalOpen()).toBeFalse();
    component.openCreateUnitModal();
    expect(component.isUnitModalOpen()).toBeTrue();
  });

  describe('GULF Curriculum 4-Country Breakdown & Stage Division', () => {
    it('should have 4 Gulf countries defined with correct codes and flags', () => {
      expect(component.GULF_COUNTRIES.length).toBe(4);
      const codes = component.GULF_COUNTRIES.map((c) => c.code);
      expect(codes).toEqual(['SA', 'QA', 'AE', 'KW']);
    });

    it('should switch selected Gulf country and update grade options accordingly', () => {
      component.selectGulfCountry('KW');
      expect(component.selectedGulfCountry()).toBe('KW');

      fixture.componentRef.setInput('selectedCurriculum', 'GULF');
      fixture.detectChanges();

      const options = component.gradeOptions();
      expect(options.length).toBe(12);
      expect(options[0].code).toBe('GRADE_12');
      expect(options[0].titleAr).toContain('الكويت');
    });

    it('should divide Gulf curriculum by stages for UAE (Cycles 1, 2, 3)', () => {
      component.selectModalGulfCountry('AE');
      const stages = component.getGulfStagesForModal();
      expect(stages.length).toBe(3);
      expect(stages[0].nameAr).toBe('الحلقة الثالثة');
      expect(stages[1].nameAr).toBe('الحلقة الثانية');
      expect(stages[2].nameAr).toBe('الحلقة الأولى');

      const gulfTrack = component.allCurriculaTracks().find((t) => t.code === 'GULF');
      expect(gulfTrack).toBeDefined();
      if (gulfTrack) {
        const cycle3Grades = component.getGradesForGulfStage(stages[0], gulfTrack);
        expect(cycle3Grades.map((g) => g.code)).toEqual(['GRADE_12', 'GRADE_11', 'GRADE_10', 'GRADE_9']);
      }
    });

    it('should divide Gulf curriculum by stages for Kuwait (Secondary, Intermediate, Primary 1-5)', () => {
      component.selectModalGulfCountry('KW');
      const stages = component.getGulfStagesForModal();
      expect(stages.length).toBe(3);
      expect(stages[0].nameAr).toBe('المرحلة الثانوية');
      expect(stages[1].nameAr).toBe('المرحلة المتوسطة');
      expect(stages[2].nameAr).toBe('المرحلة الابتدائية');

      const gulfTrack = component.allCurriculaTracks().find((t) => t.code === 'GULF');
      expect(gulfTrack).toBeDefined();
      if (gulfTrack) {
        const kwPriGrades = component.getGradesForGulfStage(stages[2], gulfTrack);
        expect(kwPriGrades.map((g) => g.code)).toEqual(['GRADE_5', 'GRADE_4', 'GRADE_3', 'GRADE_2', 'GRADE_1']);
      }
    });
  });

  describe('Descending Sorting (Secondary -> Prep -> Primary)', () => {
    it('should sort Egyptian grades descending (SEC_3 down to PRI_1)', () => {
      const egyptianTrack = component.allCurriculaTracks().find((t) => t.code === 'EGYPTIAN');
      expect(egyptianTrack).toBeDefined();
      if (egyptianTrack) {
        const codes = egyptianTrack.grades.map((g) => g.code);
        expect(codes[0]).toBe('SEC_3');
        expect(codes[codes.length - 1]).toBe('PRI_1');
      }
    });
  });

  describe('Add/Edit Grade Modal & Student Display Name Customization', () => {
    it('should open add grade modal prefilling canonical details and allowing student display name customization', () => {
      component.openAddGrade('EGYPTIAN');
      const gm = component.gradeModal();
      expect(gm.isOpen).toBeTrue();
      expect(gm.mode).toBe('add');
      expect(gm.trackCode).toBe('EGYPTIAN');
      expect(gm.titleAr).toBeTruthy();

      // Customizing student display name and new grade code in add mode
      component.gradeModal.update((s) => ({
        ...s,
        code: 'SEC_NEW_TEST',
        titleAr: 'تالتة ثانوي رياضيات متقدمة',
        titleEn: 'Grade 12 Advanced Math'
      }));

      // When saved, should add the customized grade
      component.saveGradeModal();
      const track = component.allCurriculaTracks().find((t) => t.code === 'EGYPTIAN');
      const added = track?.grades.find((g) => g.code === 'SEC_NEW_TEST');
      expect(added).toBeDefined();
      expect(added?.titleAr).toBe('تالتة ثانوي رياضيات متقدمة');
      expect(component.gradeModal().isOpen).toBeFalse();
    });

    it('should allow editing student display name for existing grade', () => {
      const egyptianTrack = component.allCurriculaTracks().find((t) => t.code === 'EGYPTIAN');
      expect(egyptianTrack).toBeDefined();
      const firstGrade = egyptianTrack!.grades[0];

      component.openEditGrade('EGYPTIAN', firstGrade);
      expect(component.gradeModal().isOpen).toBeTrue();
      expect(component.gradeModal().mode).toBe('edit');

      component.gradeModal.update((s) => ({
        ...s,
        titleAr: 'الثالث الثانوي العام المطور',
        titleEn: 'Grade 12 Advanced Elite'
      }));

      component.saveGradeModal();
      expect(component.gradeModal().isOpen).toBeFalse();

      const updatedTrack = component.allCurriculaTracks().find((t) => t.code === 'EGYPTIAN');
      const edited = updatedTrack?.grades.find((g) => g.code === firstGrade.code);
      expect(edited?.titleAr).toBe('الثالث الثانوي العام المطور');
      expect(edited?.titleEn).toBe('Grade 12 Advanced Elite');
    });

    it('should update modal canonical grades when changing Gulf country in Add Grade modal', () => {
      component.openAddGrade('GULF');
      component.onModalAddGradeCountryChange('QA');
      expect(component.modalAddGradeCountry()).toBe('QA');
      const canonGrades = component.canonicalGradesForModal();
      expect(canonGrades.length).toBe(12);
      expect(canonGrades[0].titleAr).toContain('قطر');
    });

    it('should update student display name cleanly when adding an existing canonical grade without duplicate error', () => {
      // In default state, SEC_3 already exists in EGYPTIAN track
      component.openAddGrade('EGYPTIAN');
      component.onModalGradeChange('SEC_3');
      component.gradeModal.update((s) => ({
        ...s,
        titleAr: 'الصف الثالث الثانوي — دفعة التحدي 2027',
        titleEn: '3rd Secondary — Challenge Batch 2027'
      }));

      component.saveGradeModal();
      expect(component.gradeModal().isOpen).toBeFalse();

      const track = component.allCurriculaTracks().find((t) => t.code === 'EGYPTIAN');
      const updated = track?.grades.find((g) => g.code === 'SEC_3');
      expect(updated).toBeDefined();
      expect(updated?.titleAr).toBe('الصف الثالث الثانوي — دفعة التحدي 2027');
      expect(updated?.titleEn).toBe('3rd Secondary — Challenge Batch 2027');
    });

    it('should preserve custom edited title in GULF curriculum and not override with canonical country title', () => {
      component.openAddGrade('GULF');
      component.onModalAddGradeCountryChange('AE');
      component.onModalGradeChange('GRADE_12');
      component.gradeModal.update((s) => ({
        ...s,
        titleAr: 'رياضيات 12 متقدم - منهاج الإمارات',
        titleEn: 'Grade 12 Advanced Math - UAE'
      }));

      component.saveGradeModal();

      const gulfTrack = component.allCurriculaTracks().find((t) => t.code === 'GULF');
      expect(gulfTrack).toBeDefined();

      component.selectModalGulfCountry('AE');
      const displayed = component.getDisplayedGradesForTrack(gulfTrack!);
      const grade12 = displayed.find((g) => g.code === 'GRADE_12');
      expect(grade12).toBeDefined();
      expect(grade12?.titleAr).toBe('رياضيات 12 متقدم - منهاج الإمارات');
      expect(grade12?.titleEn).toBe('Grade 12 Advanced Math - UAE');
    });

    it('should auto-generate a unique internal code for __CUSTOM__ grades without exposing GRADE_CUSTOM', () => {
      component.openAddGrade('GULF');
      component.onModalGradeChange('__CUSTOM__');
      expect(component.gradeModal().selectedCanonicalCode).toBe('__CUSTOM__');
      expect(component.gradeModal().code).toBe('');

      component.gradeModal.update((s) => ({
        ...s,
        titleAr: 'سات خليجي تمهيدي',
        titleEn: 'SAT Gulf Prep'
      }));

      component.saveGradeModal();
      const gulfTrack = component.allCurriculaTracks().find((t) => t.code === 'GULF');
      const added = gulfTrack?.grades.find((g) => g.titleAr === 'سات خليجي تمهيدي');
      expect(added).toBeDefined();
      expect(added?.code).toBe('CUSTOM_SAT_GULF_PREP');
      expect(added?.code).not.toBe('GRADE_CUSTOM');

      // Adding a second custom grade with the same title must generate a distinct code without collision
      component.openAddGrade('GULF');
      component.onModalGradeChange('__CUSTOM__');
      component.gradeModal.update((s) => ({
        ...s,
        titleAr: 'سات خليجي تمهيدي 2',
        titleEn: 'SAT Gulf Prep'
      }));
      component.saveGradeModal();
      const gulfTrackAfter = component.allCurriculaTracks().find((t) => t.code === 'GULF');
      const addedSecond = gulfTrackAfter?.grades.find((g) => g.titleAr === 'سات خليجي تمهيدي 2');
      expect(addedSecond).toBeDefined();
      expect(addedSecond?.code).toBe('CUSTOM_SAT_GULF_PREP_2');
    });

    it('should sync modalGulfCountry with selectedGulfCountry when opening grades modal', () => {
      component.selectGulfCountry('KW');
      component.openGradesModal();
      expect(component.isGradesModalOpen()).toBeTrue();
      expect(component.modalGulfCountry()).toBe('KW');
    });
  });

  describe('International Curriculum 2-Division Hierarchy & Dynamic Title Editing', () => {
    it('should initialize modalIntlDivision to AMERICAN_CURRICULUM and allow switching', () => {
      expect(component.modalIntlDivision()).toBe('AMERICAN_CURRICULUM');
      component.selectModalIntlDivision('BRITISH_CURRICULUM');
      expect(component.modalIntlDivision()).toBe('BRITISH_CURRICULUM');
    });

    it('should return 2 divisions for INTERNATIONAL track', () => {
      const intlTrack = component.allCurriculaTracks().find((t) => t.code === 'INTERNATIONAL');
      expect(intlTrack).toBeDefined();

      const divs = component.getIntlDivisionsForModal(intlTrack!);
      expect(divs.length).toBe(2);
      expect(divs[0].code).toBe('AMERICAN_CURRICULUM');
      expect(divs[1].code).toBe('BRITISH_CURRICULUM');
    });

    it('should return correct stages for American and British divisions', () => {
      const intlTrack = component.allCurriculaTracks().find((t) => t.code === 'INTERNATIONAL')!;

      component.selectModalIntlDivision('AMERICAN_CURRICULUM');
      const americanStages = component.getStagesForModalIntlDivision(intlTrack);
      expect(americanStages.length).toBe(3);
      expect(americanStages.map((s) => s.code)).toEqual([
        'ELEMENTARY_SCHOOL',
        'MIDDLE_SCHOOL',
        'HIGH_SCHOOL'
      ]);

      component.selectModalIntlDivision('BRITISH_CURRICULUM');
      const britishStages = component.getStagesForModalIntlDivision(intlTrack);
      expect(britishStages.length).toBe(5);
      expect(britishStages.map((s) => s.code)).toEqual([
        'PRIMARY_KS1',
        'PRIMARY_KS2',
        'SECONDARY_KS3',
        'KS4_IGCSE',
        'SIXTH_FORM_ALEVEL'
      ]);
    });

    it('should return correct grades for each stage in American curriculum', () => {
      const intlTrack = component.allCurriculaTracks().find((t) => t.code === 'INTERNATIONAL')!;
      component.selectModalIntlDivision('AMERICAN_CURRICULUM');

      const stages = component.getStagesForModalIntlDivision(intlTrack);
      const elementary = stages.find((s) => s.code === 'ELEMENTARY_SCHOOL')!;
      const elemGrades = component.getGradesForIntlStage(elementary, intlTrack);
      expect(elemGrades.map((g) => g.code)).toEqual([
        'US_GRADE_1', 'US_GRADE_2', 'US_GRADE_3', 'US_GRADE_4', 'US_GRADE_5'
      ]);

      const middle = stages.find((s) => s.code === 'MIDDLE_SCHOOL')!;
      const midGrades = component.getGradesForIntlStage(middle, intlTrack);
      expect(midGrades.map((g) => g.code)).toEqual([
        'US_GRADE_6', 'US_GRADE_7', 'US_GRADE_8'
      ]);

      const high = stages.find((s) => s.code === 'HIGH_SCHOOL')!;
      const highGrades = component.getGradesForIntlStage(high, intlTrack);
      expect(highGrades.map((g) => g.code)).toEqual([
        'US_GRADE_9', 'US_GRADE_10', 'US_GRADE_11', 'US_GRADE_12'
      ]);
    });

    it('should return correct grades for each stage in British curriculum', () => {
      const intlTrack = component.allCurriculaTracks().find((t) => t.code === 'INTERNATIONAL')!;
      component.selectModalIntlDivision('BRITISH_CURRICULUM');

      const stages = component.getStagesForModalIntlDivision(intlTrack);
      const ks1 = stages.find((s) => s.code === 'PRIMARY_KS1')!;
      const ks1Grades = component.getGradesForIntlStage(ks1, intlTrack);
      expect(ks1Grades.map((g) => g.code)).toEqual(['IGCSE_YEAR_1', 'IGCSE_YEAR_2']);

      const ks2 = stages.find((s) => s.code === 'PRIMARY_KS2')!;
      const ks2Grades = component.getGradesForIntlStage(ks2, intlTrack);
      expect(ks2Grades.map((g) => g.code)).toEqual([
        'IGCSE_YEAR_3', 'IGCSE_YEAR_4', 'IGCSE_YEAR_5', 'IGCSE_YEAR_6'
      ]);

      const ks3 = stages.find((s) => s.code === 'SECONDARY_KS3')!;
      const ks3Grades = component.getGradesForIntlStage(ks3, intlTrack);
      expect(ks3Grades.map((g) => g.code)).toEqual([
        'IGCSE_YEAR_7', 'IGCSE_YEAR_8', 'IGCSE_YEAR_9'
      ]);

      const ks4 = stages.find((s) => s.code === 'KS4_IGCSE')!;
      const ks4Grades = component.getGradesForIntlStage(ks4, intlTrack);
      expect(ks4Grades.map((g) => g.code)).toEqual([
        'IGCSE_YEAR_10', 'IGCSE_YEAR_11', 'IGCSE_OL'
      ]);

      const sixth = stages.find((s) => s.code === 'SIXTH_FORM_ALEVEL')!;
      const sixthGrades = component.getGradesForIntlStage(sixth, intlTrack);
      expect(sixthGrades.map((g) => g.code)).toEqual([
        'IGCSE_YEAR_12', 'IGCSE_YEAR_13', 'IGCSE_AS', 'IGCSE_AL'
      ]);
    });

    it('should handle custom grades in getOtherIntlGrades', () => {
      const intlTrack = component.allCurriculaTracks().find((t) => t.code === 'INTERNATIONAL')!;
      expect(component.getOtherIntlGrades(intlTrack).length).toBe(0);

      // Add a custom grade
      const updatedTrack = {
        ...intlTrack,
        grades: [...intlTrack.grades, { code: 'CUSTOM_INTL_AP', titleAr: 'AP كيمياء', titleEn: 'AP Chemistry', isCustom: true }]
      };
      const other = component.getOtherIntlGrades(updatedTrack);
      expect(other.length).toBe(1);
      expect(other[0].code).toBe('CUSTOM_INTL_AP');
    });

    it('should filter custom Gulf grades by countryCode in getOtherGulfGrades', () => {
      const gulfTrack = component.allCurriculaTracks().find((t) => t.code === 'GULF')!;
      component.modalGulfCountry.set('SA');

      const updatedTrack = {
        ...gulfTrack,
        grades: [
          ...gulfTrack.grades,
          { code: 'CUSTOM_SA_QUDURAT', titleAr: 'قدرات', titleEn: 'Abilities', isCustom: true, countryCode: 'SA' },
          { code: 'CUSTOM_KW_OTHER', titleAr: 'مادة كويتية', titleEn: 'Kuwait Subject', isCustom: true, countryCode: 'KW' }
        ]
      };

      const saOther = component.getOtherGulfGrades(updatedTrack);
      expect(saOther.some((g) => g.code === 'CUSTOM_SA_QUDURAT')).toBeTrue();
      expect(saOther.some((g) => g.code === 'CUSTOM_KW_OTHER')).toBeFalse();

      // Switch modal to Kuwait - SA grade should not appear
      component.modalGulfCountry.set('KW');
      const kwOther = component.getOtherGulfGrades(updatedTrack);
      expect(kwOther.some((g) => g.code === 'CUSTOM_SA_QUDURAT')).toBeFalse();
      expect(kwOther.some((g) => g.code === 'CUSTOM_KW_OTHER')).toBeTrue();
    });

    it('should support dynamic title editing for Track name', () => {
      component.openEditTrackName('INTERNATIONAL');
      expect(component.titleEditModal().isOpen).toBeTrue();
      expect(component.titleEditModal().type).toBe('track');
      expect(component.titleEditModal().trackCode).toBe('INTERNATIONAL');

      component.titleEditModal.update((s) => ({
        ...s,
        titleAr: 'المناهج الدولية واللغات',
        titleEn: 'International & Language Curricula'
      }));

      component.saveTitleEditModal();
      const track = component.allCurriculaTracks().find((t) => t.code === 'INTERNATIONAL');
      expect(track?.nameAr).toBe('المناهج الدولية واللغات');
      expect(track?.nameEn).toBe('International & Language Curricula');
      expect(component.titleEditModal().isOpen).toBeFalse();
    });

    it('should support dynamic title editing for Division name', () => {
      component.openEditDivisionName('INTERNATIONAL', 'AMERICAN_CURRICULUM');
      expect(component.titleEditModal().isOpen).toBeTrue();
      expect(component.titleEditModal().type).toBe('division');
      expect(component.titleEditModal().divisionCode).toBe('AMERICAN_CURRICULUM');

      component.titleEditModal.update((s) => ({
        ...s,
        titleAr: 'النظام الأمريكي المعتمد',
        titleEn: 'Accredited American System'
      }));

      component.saveTitleEditModal();
      const track = component.allCurriculaTracks().find((t) => t.code === 'INTERNATIONAL')!;
      const divs = component.getIntlDivisionsForModal(track);
      const americanDiv = divs.find((d) => d.code === 'AMERICAN_CURRICULUM');
      expect(americanDiv?.nameAr).toBe('النظام الأمريكي المعتمد');
      expect(americanDiv?.nameEn).toBe('Accredited American System');
    });

    it('should support dynamic title editing for Stage name', () => {
      component.openEditStageName('INTERNATIONAL', 'AMERICAN_CURRICULUM', 'ELEMENTARY_SCHOOL');
      expect(component.titleEditModal().isOpen).toBeTrue();
      expect(component.titleEditModal().type).toBe('stage');
      expect(component.titleEditModal().stageCode).toBe('ELEMENTARY_SCHOOL');

      component.titleEditModal.update((s) => ({
        ...s,
        titleAr: 'المرحلة الابتدائية التأسيسية',
        titleEn: 'Foundational Elementary Stage'
      }));

      component.saveTitleEditModal();
      const track = component.allCurriculaTracks().find((t) => t.code === 'INTERNATIONAL')!;
      const divs = component.getIntlDivisionsForModal(track);
      const americanDiv = divs.find((d) => d.code === 'AMERICAN_CURRICULUM');
      const stage = americanDiv?.stages?.find((s) => s.code === 'ELEMENTARY_SCHOOL');
      expect(stage?.nameAr).toBe('المرحلة الابتدائية التأسيسية');
      expect(stage?.nameEn).toBe('Foundational Elementary Stage');
    });

    it('should reject empty titleAr in saveTitleEditModal', () => {
      spyOn(component.toastTriggered, 'emit');
      component.openEditTrackName('INTERNATIONAL');
      component.titleEditModal.update((s) => ({ ...s, titleAr: '   ' }));
      component.saveTitleEditModal();

      expect(component.toastTriggered.emit).toHaveBeenCalledWith({
        text: 'يرجى إدخال الاسم بالعربية',
        type: 'error'
      });
      expect(component.titleEditModal().isOpen).toBeTrue();
    });

    it('should return dynamic track name and handle graduation-cap and division icon fallbacks', () => {
      expect(component.getCurriculumTrackName('INTERNATIONAL')).toBe('المناهج الدولية');
      expect(component.getDivisionIcon('graduation-cap')).toBe('graduation-cap');
      expect(component.getDivisionIcon(undefined, 'BRITISH_CURRICULUM')).toBe('graduation-cap');
      expect(component.getDivisionIcon(undefined, 'AMERICAN_CURRICULUM')).toBe('award');
    });

    it('should return filter divisions and stage grades for curriculum studio grade dropdown', () => {
      const divs = component.getIntlDivisions();
      expect(divs.length).toBe(2);

      component.selectIntlDivision('AMERICAN_CURRICULUM');
      const stages = component.getIntlStagesForSelectedDivision();
      const elemStage = stages.find((s) => s.code === 'ELEMENTARY_SCHOOL')!;
      const grades = component.getGradesForIntlStageInDivision(elemStage);
      expect(grades.map((g) => g.code)).toEqual([
        'US_GRADE_1', 'US_GRADE_2', 'US_GRADE_3', 'US_GRADE_4', 'US_GRADE_5'
      ]);
    });

    it('should warn if neither video nor file is provided when saving lecture', () => {
      spyOn(component.toastTriggered, 'emit');
      const unit = {
        id: '6735e5d32b5f63901b0f1a91',
        titleAr: 'الوحدة 1',
        titleEn: 'Unit 1',
        curriculum: 'EGYPTIAN' as any,
        gradeLevel: 'SEC_3',
        term: 'TERM_1' as any,
        type: 'STUDY_UNIT' as any,
        isPublished: true,
        priceEgp: 300,
        lectures: [],
        assessments: []
      };
      component.openLectureModal(unit);
      component.lectureForm.update((f) => ({
        ...f,
        titleAr: 'درس بدون فيديو أو ملف',
        youtubeUrl: '',
        googleDrivePdfFileId: '',
        xpReward: 10
      }));

      component.saveLecture();

      expect(component.toastTriggered.emit).toHaveBeenCalledWith({
        text: 'أدخل رابط فيديو أو ملف PDF على الأقل',
        type: 'warning'
      });
    });

    it('should omit manual durationMinutes when saving a lecture and derive duration from backend video_duration_sec', () => {
      const emittedUnits: any[] = [];
      component.unitUpdated.subscribe((u) => emittedUnits.push(u));
      const unit: any = {
        id: '6735e5d32b5f63901b0f1a92',
        titleAr: 'الوحدة 2',
        titleEn: 'Unit 2',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_3',
        term: 'TERM_1',
        type: 'STUDY_UNIT',
        isPublished: true,
        priceEgp: 300,
        lectures: [],
        assessments: []
      };

      component.openLectureModal(unit);
      component.lectureForm.update((f) => ({
        ...f,
        titleAr: 'محاضرة النهايات',
        youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        googleDrivePdfFileId: '',
        xpReward: 50
      }));

      component.saveLecture();

      const httpCtrl = TestBed.inject(HttpTestingController);
      const req = httpCtrl.expectOne('/api/v1/admin/lectures');
      expect(req.request.method).toBe('POST');
      expect('durationMinutes' in req.request.body).toBeFalse();
      req.flush({
        success: true,
        data: {
          _id: 'lec_auto_dur',
          order_index: 1,
          lecture_title_ar: 'محاضرة النهايات',
          lecture_title_en: 'محاضرة النهايات',
          youtube_encrypted_id: 'enc_id',
          video_duration_sec: 1620
        }
      });

      expect(emittedUnits.length).toBe(1);
      expect(emittedUnits[0].lectures[0].durationMinutes).toBe(27);
    });

    it('should require confirmation before deleting a lecture', () => {
      const unit: any = {
        id: 'unit-123',
        titleAr: 'وحدة تجريبية',
        titleEn: 'Test Unit',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_1',
        term: 'TERM_1',
        type: 'STUDY_UNIT',
        isPublished: true,
        priceEgp: 200,
        lectures: [
          {
            id: 'lec-456',
            order: 2,
            titleAr: 'محاضرة الجبر وحساب المثلثات',
            titleEn: 'Algebra Lecture',
            xpReward: 10,
            isFree: false,
            isPrintAllowed: true
          }
        ],
        assessments: []
      };

      spyOn(component, 'openConfirm').and.callThrough();
      const http = TestBed.inject(HttpClient);
      spyOn(http, 'delete').and.returnValue(of(undefined));

      component.deleteLecture(unit, 'lec-456');

      expect(component.openConfirm).toHaveBeenCalled();
      expect(component.confirmDialog().isOpen).toBeTrue();
      expect(component.confirmDialog().title).toBe('حذف المحاضرة');
      expect(component.confirmDialog().message).toContain('محاضرة الجبر وحساب المثلثات');

      // Now simulate user confirming deletion
      component.proceedConfirm();

      expect(http.delete).toHaveBeenCalledWith('/api/v1/admin/lectures/lec-456');
    });

    it('should require confirmation before deleting an assessment', () => {
      const unit: any = {
        id: 'unit-123',
        titleAr: 'وحدة تجريبية',
        titleEn: 'Test Unit',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_1',
        term: 'TERM_1',
        type: 'STUDY_UNIT',
        isPublished: true,
        priceEgp: 200,
        lectures: [],
        assessments: [
          {
            id: 'asm-789',
            titleAr: 'امتحان منتصف الفصل',
            titleEn: 'Midterm Exam',
            type: 'COMPREHENSIVE_EXAM',
            questions: [],
            submissionsCount: 0,
            calculatorType: 'DESMOS'
          }
        ]
      };

      spyOn(component, 'openConfirm').and.callThrough();
      const http = TestBed.inject(HttpClient);
      spyOn(http, 'delete').and.returnValue(of(undefined));

      component.deleteAssessment(unit, 'asm-789');

      expect(component.openConfirm).toHaveBeenCalled();
      expect(component.confirmDialog().isOpen).toBeTrue();
      expect(component.confirmDialog().title).toBe('حذف التقييم');
      expect(component.confirmDialog().message).toContain('امتحان منتصف الفصل');

      // Now simulate user confirming deletion
      component.proceedConfirm();

      expect(http.delete).toHaveBeenCalledWith('/api/v1/admin/assessments/asm-789');
    });
  });

  describe('Units, Lectures, and Grades Reordering Suite', () => {
    it('should reorder units up and down sequentially', () => {
      const units: any[] = [
        { id: 'u1', titleAr: 'الوحدة الأولى', order: 1, lectures: [], assessments: [] },
        { id: 'u2', titleAr: 'الوحدة الثانية', order: 2, lectures: [], assessments: [] },
        { id: 'u3', titleAr: 'الوحدة الثالثة', order: 3, lectures: [], assessments: [] }
      ];
      fixture.componentRef.setInput('units', units);
      fixture.detectChanges();

      spyOn(component.unitsReordered, 'emit');
      const http = TestBed.inject(HttpClient);
      spyOn(http, 'put').and.returnValue(of({ success: true }));

      // Move u2 up (index 1 -> index 0)
      component.moveUnitUp(1);
      expect(component.unitsReordered.emit).toHaveBeenCalledWith([
        jasmine.objectContaining({ id: 'u2', order: 1 }),
        jasmine.objectContaining({ id: 'u1', order: 2 }),
        jasmine.objectContaining({ id: 'u3', order: 3 })
      ]);
      expect(http.put).toHaveBeenCalledWith(
        '/api/v1/admin/curriculum-units/reorder',
        jasmine.objectContaining({ unitIds: ['u2', 'u1', 'u3'] })
      );

      // Move top unit up should do nothing
      (component.unitsReordered.emit as jasmine.Spy).calls.reset();
      component.moveUnitUp(0);
      expect(component.unitsReordered.emit).not.toHaveBeenCalled();

      // Move bottom unit down should do nothing
      component.moveUnitDown(2);
      expect(component.unitsReordered.emit).not.toHaveBeenCalled();
    });

    it('should reorder lectures inside a unit up and down', () => {
      const unit: any = {
        id: 'u1',
        titleAr: 'الوحدة الأولى',
        lectures: [
          { id: 'l1', titleAr: 'محاضرة 1', order: 1 },
          { id: 'l2', titleAr: 'محاضرة 2', order: 2 }
        ],
        assessments: []
      };

      spyOn(component.unitUpdated, 'emit');
      const http = TestBed.inject(HttpClient);
      spyOn(http, 'put').and.returnValue(of({ success: true }));

      // Move l2 up (index 1 -> index 0)
      component.moveLectureUp(unit, 1);
      expect(component.unitUpdated.emit).toHaveBeenCalledWith(
        jasmine.objectContaining({
          id: 'u1',
          lectures: [
            jasmine.objectContaining({ id: 'l2', order: 1 }),
            jasmine.objectContaining({ id: 'l1', order: 2 })
          ]
        })
      );
      expect(http.put).toHaveBeenCalledWith(
        '/api/v1/admin/lectures/reorder',
        jasmine.objectContaining({
          unitId: 'u1',
          lectureIds: ['l2', 'l1']
        })
      );
    });

    it('should reorder unit assessments up/down via PUT /api/v1/admin/assessments/reorder', () => {
      const unit: UnitPackageAdminItem = {
        id: 'u1',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'PREP_2',
        term: 'TERM_1',
        type: 'STUDY_UNIT',
        titleAr: 'الوحدة 1',
        titleEn: 'Unit 1',
        priceEgp: 100,
        isPublished: true,
        order: 1,
        lectures: [],
        assessments: [
          {
            id: 'asm1',
            unitId: 'u1',
            titleAr: 'كويز 1',
            titleEn: 'Quiz 1',
            type: 'QUIZ',
            durationMinutes: 15,
            passPercentage: 60,
            maxAttempts: 1,
            calculatorType: 'NONE',
            questions: [],
            submissionsCount: 0
          },
          {
            id: 'asm2',
            unitId: 'u1',
            titleAr: 'كويز 2',
            titleEn: 'Quiz 2',
            type: 'QUIZ',
            durationMinutes: 15,
            passPercentage: 60,
            maxAttempts: 1,
            calculatorType: 'NONE',
            questions: [],
            submissionsCount: 0
          }
        ]
      };
      spyOn(component.unitUpdated, 'emit');
      const http = TestBed.inject(HttpClient);
      spyOn(http, 'put').and.returnValue(of({ success: true }));

      component.moveAssessmentUp(unit, 1);
      expect(component.unitUpdated.emit).toHaveBeenCalledWith(
        jasmine.objectContaining({
          id: 'u1',
          assessments: [
            jasmine.objectContaining({ id: 'asm2' }),
            jasmine.objectContaining({ id: 'asm1' })
          ]
        })
      );
      expect(http.put).toHaveBeenCalledWith(
        '/api/v1/admin/assessments/reorder',
        jasmine.objectContaining({
          unitId: 'u1',
          assessmentIds: ['asm2', 'asm1']
        })
      );
    });

    it('should reorder grades inside a curriculum track', () => {
      const track = component.allCurriculaTracks().find((t) => t.code === 'EGYPTIAN');
      expect(track).toBeDefined();

      const initialFirst = track!.grades[0].code;
      const initialSecond = track!.grades[1].code;

      const http = TestBed.inject(HttpClient);
      spyOn(http, 'put').and.returnValue(of({ success: true }));

      // Move second grade up to first
      component.moveGradeUp('EGYPTIAN', initialSecond);

      const updatedTrack = component.allCurriculaTracks().find((t) => t.code === 'EGYPTIAN');
      expect(updatedTrack!.grades[0].code).toBe(initialSecond);
      expect(updatedTrack!.grades[0].order).toBe(1);
      expect(updatedTrack!.grades[1].code).toBe(initialFirst);
      expect(updatedTrack!.grades[1].order).toBe(2);
      expect(http.put).toHaveBeenCalledWith(
        '/api/v1/admin/cms-config/active-grades',
        jasmine.any(Object)
      );
    });

    it('should preserve custom persisted grade order after refresh instead of resetting to hardcoded descending order', () => {
      const http = TestBed.inject(HttpClient);
      spyOn(http, 'get').and.returnValue(
        of({
          success: true,
          data: {
            activeGrades: ['PRI_1', 'SEC_3', 'PREP_2'],
            curriculaTracks: [
              {
                code: 'EGYPTIAN',
                nameAr: 'المنهج المصري',
                nameEn: 'Egyptian Curriculum',
                grades: [
                  { code: 'PRI_1', titleAr: 'الأول الابتدائي', order: 1 },
                  { code: 'PREP_2', titleAr: 'الثاني الإعدادي', order: 2 },
                  { code: 'SEC_3', titleAr: 'الثالث الثانوي', order: 3 }
                ]
              }
            ]
          }
        })
      );

      component.loadActiveGrades();

      const reloaded = component.allCurriculaTracks().find((t) => t.code === 'EGYPTIAN');
      expect(reloaded).toBeDefined();
      expect(reloaded!.grades.map((g) => g.code)).toEqual(['PRI_1', 'PREP_2', 'SEC_3']);
      expect(reloaded!.grades.map((g) => g.order)).toEqual([1, 2, 3]);
    });

    it('should reorder international stages inside division', () => {
      const track = component.allCurriculaTracks().find((t) => t.code === 'INTERNATIONAL');
      expect(track).toBeDefined();

      const divs = component.getIntlDivisionsForModal(track!);
      const americanDiv = divs.find((d) => d.code === 'AMERICAN_CURRICULUM');
      expect(americanDiv).toBeDefined();
      expect(americanDiv!.stages!.length).toBeGreaterThan(1);

      const initialStage0 = americanDiv!.stages![0].code;
      const initialStage1 = americanDiv!.stages![1].code;

      const http = TestBed.inject(HttpClient);
      spyOn(http, 'put').and.returnValue(of({ success: true }));

      component.moveStageUp('INTERNATIONAL', 'AMERICAN_CURRICULUM', initialStage1);

      const updatedTrack = component.allCurriculaTracks().find((t) => t.code === 'INTERNATIONAL');
      const updatedDivs = component.getIntlDivisionsForModal(updatedTrack!);
      const updatedAmDiv = updatedDivs.find((d) => d.code === 'AMERICAN_CURRICULUM');
      expect(updatedAmDiv!.stages![0].code).toBe(initialStage1);
      expect(updatedAmDiv!.stages![1].code).toBe(initialStage0);
    });

    it('should reorder gulf stages and preserve order property', () => {
      const track = component.allCurriculaTracks().find((t) => t.code === 'GULF');
      expect(track).toBeDefined();

      const stages = component.getGulfStagesForModal(track!);
      expect(stages.length).toBeGreaterThan(1);
      const stage0 = stages[0].code;
      const stage1 = stages[1].code;

      const http = TestBed.inject(HttpClient);
      spyOn(http, 'put').and.returnValue(of({ success: true }));

      component.moveGulfStageUp('GULF', 'SA', stage1);

      const updatedTrack = component.allCurriculaTracks().find((t) => t.code === 'GULF');
      const updatedStages = component.getGulfStagesForModal(updatedTrack!);
      expect(updatedStages[0].code).toBe(stage1);
      expect(updatedStages[0].order).toBe(1);
      expect(updatedStages[1].code).toBe(stage0);
      expect(updatedStages[1].order).toBe(2);
    });

    it('should retain order in getDisplayedGradesForTrack and getOverviewGradesForTrack for GULF', () => {
      const track = component.allCurriculaTracks().find((t) => t.code === 'GULF');
      expect(track).toBeDefined();

      // Assign custom order to first 2 grades
      const modifiedGrades = track!.grades.map((g, idx) => ({ ...g, order: idx + 1 }));
      component.allCurriculaTracks.update((tracks) =>
        tracks.map((t) => (t.code === 'GULF' ? { ...t, grades: modifiedGrades } : t))
      );

      const updatedTrack = component.allCurriculaTracks().find((t) => t.code === 'GULF')!;
      const displayed = component.getDisplayedGradesForTrack(updatedTrack);
      expect(displayed.length).toBeGreaterThan(0);
      expect(displayed[0].order).toBe(1);

      const overview = component.getOverviewGradesForTrack(updatedTrack);
      expect(overview.length).toBeGreaterThan(0);
      expect(overview[0].order).toBe(1);
    });

    it('should manage independent collapsible track lists for Active Grades Overview', () => {
      expect(component.isOverviewTrackExpanded('EGYPTIAN')).toBeFalse();
      expect(component.isOverviewTrackExpanded('GULF')).toBeFalse();

      component.toggleOverviewTrack('EGYPTIAN');
      expect(component.isOverviewTrackExpanded('EGYPTIAN')).toBeTrue();
      expect(component.isOverviewTrackExpanded('GULF')).toBeFalse();

      component.toggleOverviewTrack('GULF');
      expect(component.isOverviewTrackExpanded('EGYPTIAN')).toBeTrue();
      expect(component.isOverviewTrackExpanded('GULF')).toBeTrue();

      component.toggleOverviewTrack('EGYPTIAN');
      expect(component.isOverviewTrackExpanded('EGYPTIAN')).toBeFalse();
      expect(component.isOverviewTrackExpanded('GULF')).toBeTrue();

      component.activeGrades.set(['SEC_1', 'SEC_3']);
      const sampleGrades = [
        { code: 'SEC_1', titleAr: 'أولى ثانوي', titleEn: 'Grade 10' },
        { code: 'SEC_2', titleAr: 'ثانية ثانوي', titleEn: 'Grade 11' },
        { code: 'SEC_3', titleAr: 'ثالثة ثانوي', titleEn: 'Grade 12' }
      ];
      expect(component.getActiveGradesCountForList(sampleGrades)).toBe(2);
    });

    it('should not auto-open math keyboard on input focus, dismiss it on modal close/cancel, and normalize LaTeX visually', () => {
      component.openAssessmentEditor({
        id: 'asm_kb_test',
        unitId: 'unit_1',
        lectureId: null,
        titleAr: 'اختبار الكيبورد الرياضي',
        type: 'QUIZ',
        calculatorType: 'NONE',
        durationMinutes: 20,
        xpReward: 10,
        referenceSheetUrl: null,
        requiresTeacherReview: false,
        submissionsCount: 0,
        questions: [
          {
            id: 'q_latex_1',
            order: 1,
            type: 'MCQ',
            textAr: '$\\frac{3}{5} + \\sqrt{16} + x^{4}$',
            options: ['$x^{2}$', '$\\frac{1}{2}$', '$\\lim_{x \\to 0} x$', '$\\text{سم}$'],
            correctOptionIndex: 0,
            points: 5
          }
        ]
      });
      fixture.detectChanges();

      const hostEl: HTMLElement = fixture.nativeElement;
      const questionSurface = hostEl.querySelector('#curriculumQuestionComposer [data-testid="visual-math-editor"]') as HTMLElement;
      expect(questionSurface).toBeTruthy();

      // Focusing visual editor sets target WITHOUT auto-opening keyboard
      questionSurface.dispatchEvent(new FocusEvent('focus'));
      fixture.detectChanges();
      expect(component.mathKeyboardTarget()).toBeTruthy();
      expect(component.isMathKeyboardOpen()).toBeFalse();

      // Focusing MCQ option sets target WITHOUT auto-opening keyboard
      const mcqSurface = hostEl.querySelector('#curriculumQuestionComposer [data-opt-index="0"]') as HTMLElement;
      expect(mcqSurface).toBeTruthy();
      mcqSurface.dispatchEvent(new FocusEvent('focus'));
      fixture.detectChanges();
      expect(component.mathKeyboardTarget()).toBeTruthy();
      expect(component.isMathKeyboardOpen()).toBeFalse();

      // Explicitly opening keyboard opens it
      component.openMathKeyboard(component.mathKeyboardTarget()!);
      fixture.detectChanges();
      expect(component.isMathKeyboardOpen()).toBeTrue();
      expect(hostEl.querySelector('app-math-virtual-keyboard aside')).toBeTruthy();

      // Editing LaTeX question keeps valid LaTeX behind the scenes while rendering visual KaTeX with zero raw LaTeX in DOM
      const existingQ = component.activeAssessment()!.questions[0];
      component.editQuestion(existingQ);
      fixture.detectChanges();
      expect(component.newQuestionTextAr()).toBe('$\\frac{3}{5} + \\sqrt{16} + x^{4}$');
      const inlineSurface = hostEl.querySelector('[data-testid="curriculum-inline-question-editor"] [data-testid="visual-math-editor"]') as HTMLElement;
      expect(inlineSurface).toBeTruthy();
      expect(inlineSurface.querySelector('.katex')).toBeTruthy();
      expect(inlineSurface.textContent).not.toContain('$');
      expect(inlineSurface.textContent).not.toContain('\\frac');
      expect(inlineSurface.textContent).not.toContain('\\sqrt');

      // Cancelling edit closes keyboard cleanly
      component.cancelQuestionEdit();
      fixture.detectChanges();
      expect(component.isMathKeyboardOpen()).toBeFalse();
      expect(component.mathKeyboardTarget()).toBeNull();

      // Closing assessment editor always dismisses and unmounts math keyboard
      component.openMathKeyboard(component.visualEditors()[0]);
      fixture.detectChanges();
      expect(component.isMathKeyboardOpen()).toBeTrue();

      component.closeAssessmentEditor();
      fixture.detectChanges();
      expect(component.isAssessmentEditorOpen()).toBeFalse();
      expect(component.isMathKeyboardOpen()).toBeFalse();
      expect(component.mathKeyboardTarget()).toBeNull();
      expect(hostEl.querySelector('app-math-virtual-keyboard')).toBeNull();
    });

    it('should remove duplicate question options button, remove math preview bar, and render thicker grade borders', () => {
      component.toggleOverviewTrack('EGYPTIAN');
      fixture.detectChanges();

      const hostEl: HTMLElement = fixture.nativeElement;
      const gradeRows = hostEl.querySelectorAll('.border-\\[2\\.5px\\]');
      expect(gradeRows.length).toBeGreaterThan(0);

      component.openAssessmentEditor({
        id: 'asm_clean_ui_test',
        unitId: 'unit_1',
        lectureId: null,
        titleAr: 'اختبار واجهة المحرر',
        type: 'QUIZ',
        calculatorType: 'NONE',
        durationMinutes: 15,
        xpReward: 10,
        referenceSheetUrl: null,
        requiresTeacherReview: false,
        submissionsCount: 0,
        questions: []
      });
      component.newQuestionTextAr.set('sin(30°)');
      fixture.detectChanges();

      const composerEl = hostEl.querySelector('#curriculumQuestionComposer') as HTMLElement;
      expect(composerEl).toBeTruthy();
      expect(composerEl.textContent).not.toContain('خيارات نوع السؤال');
      expect(composerEl.textContent).not.toContain('Question Options');
      expect(composerEl.textContent).not.toContain('معاينة:');
      expect(composerEl.querySelector('app-math-formula')).toBeNull();
      expect(composerEl.querySelector('select')).toBeTruthy();
    });
  });

  describe('Two-Module Assessment System in Curriculum Studio (Quizzes & Comprehensive Exams)', () => {
    let httpTestingController: HttpTestingController;

    const mockUnit: UnitPackageAdminItem = {
      id: '65f1a2b3c4d5e6f7a8b9c0d1',
      titleAr: 'الوحدة الأولى',
      titleEn: 'Unit 1',
      curriculum: 'EGYPTIAN',
      gradeLevel: 'SEC_3',
      term: 'TERM_1',
      type: 'STUDY_UNIT',
      isPublished: true,
      priceEgp: 100,
      lectures: [],
      assessments: []
    };

    beforeEach(() => {
      httpTestingController = TestBed.inject(HttpTestingController);
      const reqs = httpTestingController.match('/api/v1/public/active-grades');
      reqs.forEach((r) => r.flush({ success: true, data: [] }));
    });

    afterEach(() => {
      httpTestingController.verify();
    });

    it('should initialize newAssessmentForm with two-module defaults', () => {
      component.openCreateAssessmentModal(mockUnit);
      const form = component.newAssessmentForm();
      expect(form.isMultiModule).toBeFalse();
      expect(form.module1TimeMinutes).toBe(35);
      expect(form.module2TimeMinutes).toBe(35);
    });

    it('should force isMultiModule to false when assessment type is set to HOMEWORK', () => {
      component.openCreateAssessmentModal(mockUnit);
      component.newAssessmentForm.update((f) => ({ ...f, isMultiModule: true }));
      expect(component.newAssessmentForm().isMultiModule).toBeTrue();

      component.setAssessmentType('HOMEWORK');
      expect(component.newAssessmentForm().type).toBe('HOMEWORK');
      expect(component.newAssessmentForm().isMultiModule).toBeFalse();
    });

    it('should calculate duration and send multi-module fields when creating QUIZ or COMPREHENSIVE_EXAM', () => {
      spyOn(component.unitUpdated, 'emit');
      component.openCreateAssessmentModal(mockUnit);
      component.newAssessmentForm.update((f) => ({
        ...f,
        type: 'COMPREHENSIVE_EXAM',
        titleAr: 'امتحان شامل تجريبي',
        xpReward: 10,
        isMultiModule: true,
        module1TimeMinutes: 35,
        module2TimeMinutes: 25,
        durationMinutes: 10
      }));

      component.saveNewAssessment();

      const req = httpTestingController.expectOne('/api/v1/admin/assessments');
      expect(req.request.method).toBe('POST');
      expect(req.request.body.is_multi_module).toBeTrue();
      expect(req.request.body.module_1_time_minutes).toBe(35);
      expect(req.request.body.module_2_time_minutes).toBe(25);
      expect(req.request.body.duration_minutes).toBe(60);
      expect(req.request.body.time_limit_minutes).toBe(60);

      req.flush({
        success: true,
        data: {
          id: 'asm_multi_comp_1',
          unit_id: '65f1a2b3c4d5e6f7a8b9c0d1',
          title_ar: 'امتحان شامل تجريبي',
          assessment_type: 'COMPREHENSIVE_EXAM',
          is_multi_module: true,
          module_1_time_minutes: 35,
          module_2_time_minutes: 25,
          duration_minutes: 60,
          calculator_mode: 'NONE',
          questions: []
        }
      });

      expect(component.unitUpdated.emit).toHaveBeenCalledWith(jasmine.objectContaining({
        assessments: jasmine.arrayContaining([
          jasmine.objectContaining({
            id: 'asm_multi_comp_1',
            isMultiModule: true,
            module1TimeMinutes: 35,
            module2TimeMinutes: 25,
            durationMinutes: 60
          })
        ])
      }));
    });

    it('should assign moduleIndex 2 to question when composer selects Module 2', () => {
      const mockAsm: AssessmentAdminItem = {
        id: 'asm_test_editor',
        unitId: 'unit_1',
        lectureId: null,
        titleAr: 'كويز تفاعلي',
        type: 'QUIZ',
        calculatorType: 'NONE',
        durationMinutes: 70,
        isMultiModule: true,
        module1TimeMinutes: 35,
        module2TimeMinutes: 35,
        submissionsCount: 0,
        questions: []
      };

      component.openAssessmentEditor(mockAsm);
      expect(component.newQuestionModuleIndex()).toBe(1);
      expect(component.moduleFilterTab()).toBe('ALL');

      component.newQuestionModuleIndex.set(2);
      component.newQuestionTextAr.set('Calculate derivative of f(x) = x^2');
      component.newQuestionOptions.set(['2x', 'x', 'x^2', '2']);
      component.newQuestionCorrectIndex.set(0);

      component.addQuestionToAssessment();

      const patchReq = httpTestingController.expectOne('/api/v1/admin/assessments/asm_test_editor');
      expect(patchReq.request.method).toBe('PATCH');
      patchReq.flush({ success: true });

      const active = component.activeAssessment();
      expect(active?.questions.length).toBe(1);
      expect(active?.questions[0].moduleIndex).toBe(2);
      expect(component.module2QuestionsCount()).toBe(1);
      expect(component.module1QuestionsCount()).toBe(0);
    });

    it('should filter questions properly according to moduleFilterTab', () => {
      const mockAsm: AssessmentAdminItem = {
        id: 'asm_filter_test',
        unitId: 'unit_1',
        lectureId: null,
        titleAr: 'امتحان تجريبي',
        type: 'QUIZ',
        calculatorType: 'NONE',
        durationMinutes: 70,
        isMultiModule: true,
        module1TimeMinutes: 35,
        module2TimeMinutes: 35,
        submissionsCount: 0,
        questions: [
          {
            id: 'q1',
            order: 1,
            type: 'MCQ',
            textAr: 'سؤال موديول 1',
            options: ['A', 'B'],
            correctOptionIndex: 0,
            points: 5,
            moduleIndex: 1
          },
          {
            id: 'q2',
            order: 2,
            type: 'MCQ',
            textAr: 'سؤال موديول 2',
            options: ['C', 'D'],
            correctOptionIndex: 1,
            points: 5,
            moduleIndex: 2
          }
        ]
      };

      component.openAssessmentEditor(mockAsm);

      component.moduleFilterTab.set('ALL');
      expect(component.filteredQuestions().length).toBe(2);

      component.moduleFilterTab.set(1);
      expect(component.filteredQuestions().length).toBe(1);
      expect(component.filteredQuestions()[0].id).toBe('q1');

      component.moduleFilterTab.set(2);
      expect(component.filteredQuestions().length).toBe(1);
      expect(component.filteredQuestions()[0].id).toBe('q2');
    });

    it('should send multi-module attributes and per-question module_index on saveAssessmentSettings', () => {
      spyOn(component.assessmentSaved, 'emit');
      const mockAsm: AssessmentAdminItem = {
        id: 'asm_save_patch',
        unitId: 'unit_1',
        lectureId: null,
        titleAr: 'امتحان نهائي',
        type: 'COMPREHENSIVE_EXAM',
        calculatorType: 'DESMOS',
        durationMinutes: 60,
        isMultiModule: true,
        module1TimeMinutes: 35,
        module2TimeMinutes: 30,
        submissionsCount: 0,
        questions: [
          {
            id: 'q_mod1',
            order: 1,
            type: 'MCQ',
            textAr: 'Q1',
            options: ['1', '2'],
            correctOptionIndex: 0,
            points: 5,
            moduleIndex: 1
          },
          {
            id: 'q_mod2',
            order: 2,
            type: 'MCQ',
            textAr: 'Q2',
            options: ['3', '4'],
            correctOptionIndex: 1,
            points: 5,
            moduleIndex: 2
          }
        ]
      };

      component.openAssessmentEditor(mockAsm);
      component.saveAssessmentSettings();

      const req = httpTestingController.expectOne('/api/v1/admin/assessments/asm_save_patch');
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body.is_multi_module).toBeTrue();
      expect(req.request.body.module_1_time_minutes).toBe(35);
      expect(req.request.body.module_2_time_minutes).toBe(30);
      expect(req.request.body.duration_minutes).toBe(65);
      expect(req.request.body.questions[0].module_index).toBe(1);
      expect(req.request.body.questions[1].module_index).toBe(2);

      req.flush({ success: true });

      expect(component.assessmentSaved.emit).toHaveBeenCalledWith(jasmine.objectContaining({
        id: 'asm_save_patch',
        isMultiModule: true,
        module1TimeMinutes: 35,
        module2TimeMinutes: 30,
        durationMinutes: 65
      }));
    });

    it('should auto-persist AI-extracted questions in CurriculumStudio and restore both questions and uploaded file on reopen after refresh', async () => {
      const sessionService = TestBed.inject(AiExtractionSessionService);
      spyOn(component.assessmentSaved, 'emit');

      const asmId = `asm_curr_persist_${Date.now()}`;
      const mockAsm: AssessmentAdminItem = {
        id: asmId,
        unitId: 'unit_1',
        lectureId: null,
        titleAr: 'كويز استخراج وحفظ',
        type: 'QUIZ',
        calculatorType: 'NONE',
        durationMinutes: 20,
        submissionsCount: 0,
        questions: []
      };

      await sessionService.saveSession({
        assessmentId: asmId,
        fileName: 'curriculum_file.pdf',
        fileType: 'pdf',
        fileBlob: new Blob(['%PDF-1.4 unit'], { type: 'application/pdf' }),
        uploadedImages: [],
        pageNumber: 12,
        totalPages: 30,
        currentDataUrl: 'data:image/webp;base64,p12',
        pageScopeMode: 'CURRENT_PAGE',
        extractionMode: 'SMART_HYBRID',
        stagedQuestions: [],
        currentStep: 'PREVIEW_AND_PAGE',
        updatedAt: Date.now()
      });

      component.openAssessmentEditor(mockAsm);
      await new Promise((r) => setTimeout(r, 60));
      expect(component.cachedFileSession()?.fileName).toBe('curriculum_file.pdf');
      expect(component.cachedFileSession()?.pageNumber).toBe(12);

      component.onQuestionsExtracted([
        {
          id: 'q_curr_ext_1',
          order: 0,
          type: 'MCQ',
          textAr: 'سؤال مستخرج في الوحدة',
          options: ['أ', 'ب', 'ج', 'د'],
          correctOptionIndex: 1,
          points: 5
        }
      ]);

      const req = httpTestingController.expectOne(`/api/v1/admin/assessments/${asmId}`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body.questions.length).toBe(1);
      // Do NOT flush yet or flush an error so local draft remains, verifying both close & reopen restoration
      req.flush('Temporary network error', { status: 500, statusText: 'Server Error' });

      expect(component.assessmentSaved.emit).toHaveBeenCalledWith(jasmine.objectContaining({
        id: asmId,
        questions: jasmine.arrayContaining([
          jasmine.objectContaining({ textAr: 'سؤال مستخرج في الوحدة' })
        ])
      }));

      // Exit exam editor without clicking Save (triggers retry auto-persist since previous PATCH failed),
      // clear in-memory file cache to simulate refresh, and reopen stale mockAsm
      component.closeAssessmentEditor();
      const retryReq = httpTestingController.expectOne(`/api/v1/admin/assessments/${asmId}`);
      expect(retryReq.request.method).toBe('PATCH');
      retryReq.flush('Temporary network error', { status: 500, statusText: 'Server Error' });
      (component as any).assessmentFileSessions.set({});
      sessionService.clearMemoryCache();

      component.openAssessmentEditor({ ...mockAsm, questions: [] });
      await new Promise((r) => setTimeout(r, 80));

      expect(component.activeAssessment()?.questions.length).toBe(1);
      expect(component.activeAssessment()?.questions[0].textAr).toBe('سؤال مستخرج في الوحدة');
      expect(component.cachedFileSession()?.fileName).toBe('curriculum_file.pdf');
      expect(component.cachedFileSession()?.pageNumber).toBe(12);

      await component.draftService.deleteDraft(asmId);
      await sessionService.deleteSession(asmId);
    });

    it('should keep Module 2 selected across consecutive question additions and sync filter tabs with AI extraction', async () => {
      const asmId = 'asm_curric_m2_flow_1';
      const baseAsm: AssessmentAdminItem = {
        id: asmId,
        unitId: 'unit_m2_1',
        titleAr: 'كويز موديولين بالوحدة',
        type: 'QUIZ',
        calculatorType: 'NONE',
        durationMinutes: 70,
        isMultiModule: false,
        submissionsCount: 0,
        questions: []
      };

      component.openAssessmentEditor(baseAsm);
      component.toggleEditorMultiModule();
      expect(component.activeAssessment()?.isMultiModule).toBeTrue();

      // Switch to Module 2 filter tab -> composer module target syncs to 2
      component.selectModuleFilterTab(2);
      expect(component.newQuestionModuleIndex()).toBe(2);

      // Switch filter back to ALL, add two consecutive questions targeted at Module 2
      component.selectModuleFilterTab('ALL');
      component.selectComposerModule(2);
      component.newQuestionType.set('MCQ');
      component.newQuestionTextAr.set('سؤال 1 في الموديول الثاني');
      component.newQuestionOptions.set(['1', '2', '3', '4']);
      component.addQuestionToAssessment();
      httpTestingController.expectOne(`/api/v1/admin/assessments/${asmId}`).flush({ success: true, data: {} });

      expect(component.newQuestionModuleIndex()).toBe(2);

      component.newQuestionType.set('MCQ');
      component.newQuestionTextAr.set('سؤال 2 في الموديول الثاني');
      component.newQuestionOptions.set(['5', '6', '7', '8']);
      component.addQuestionToAssessment();
      httpTestingController.expectOne(`/api/v1/admin/assessments/${asmId}`).flush({ success: true, data: {} });

      expect(component.module2QuestionsCount()).toBe(2);
      expect(component.module1QuestionsCount()).toBe(0);
      expect(component.activeAssessment()?.questions.every((q) => q.moduleIndex === 2)).toBeTrue();

      // Switch filter tab to 1, then extract questions without explicit moduleIndex while composer is still M2
      component.selectModuleFilterTab(1);
      component.selectComposerModule(2);
      component.onQuestionsExtracted([
        {
          id: 'q_ai_m2',
          order: 0,
          type: 'MCQ',
          textAr: 'سؤال مستخرج للموديول الثاني',
          options: ['أ', 'ب', 'ج', 'د'],
          correctOptionIndex: 0,
          points: 5
        }
      ]);
      httpTestingController.expectOne(`/api/v1/admin/assessments/${asmId}`).flush({ success: true, data: {} });

      expect(component.module2QuestionsCount()).toBe(3);
      expect(component.moduleFilterTab()).toBe(2);
      expect(component.filteredQuestions().length).toBe(3);

      await component.draftService.deleteDraft(asmId);
    });
  });

  describe('Grade Student Preview Integration', () => {
    it('should not render standalone preview buttons on unit assessment cards', () => {
      const sampleUnit: UnitPackageAdminItem = {
        id: 'unit_prev_1',
        order: 1,
        titleAr: 'الوحدة الأولى',
        titleEn: 'Unit 1',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_3',
        term: 'TERM_1',
        type: 'STUDY_UNIT',
        isPublished: true,
        priceEgp: 250,
        lectures: [],
        assessments: [
          {
            id: 'asm_curr_prev',
            unitId: 'unit_prev_1',
            lectureId: null,
            titleAr: 'كويز معاينة المناهج',
            titleEn: 'Curriculum Preview Quiz',
            type: 'QUIZ',
            calculatorType: 'NONE',
            durationMinutes: 20,
            isPublished: true,
            submissionsCount: 0,
            questions: []
          }
        ]
      };

      fixture.componentRef.setInput('units', [sampleUnit]);
      fixture.detectChanges();

      const hostEl: HTMLElement = fixture.nativeElement;
      expect(hostEl.querySelector('[data-testid="curriculum-assessment-preview-btn"]')).toBeNull();
    });

    it('should open GradeStudentPreviewModalComponent with activeAcademicTerm when clicking Student Preview button', async () => {
      const httpTestingController = TestBed.inject(HttpTestingController);
      httpTestingController.match('/api/v1/public/active-grades').forEach((r) =>
        r.flush({ success: true, data: { activeGrades: ['SEC_3'], curriculaTracks: [] } })
      );

      fixture.componentRef.setInput('selectedTerm', 'TERM_1');
      fixture.componentRef.setInput('activeAcademicTerm', 'TERM_2');
      fixture.detectChanges();

      const hostEl: HTMLElement = fixture.nativeElement;
      const studentPreviewBtn: HTMLButtonElement | null = hostEl.querySelector('[data-testid="curriculum-student-preview-btn"]');
      expect(studentPreviewBtn).toBeTruthy();

      studentPreviewBtn?.click();
      fixture.detectChanges();
      expect(component.isStudentPreviewOpen()).toBeTrue();

      const deferBlocks = await fixture.getDeferBlocks();
      for (const block of deferBlocks) {
        await block.render(DeferBlockState.Complete);
      }
      fixture.detectChanges();

      // Must query TERM_2 (activeAcademicTerm), NOT TERM_1 (selectedTerm in editor filter bar)
      httpTestingController.match('/api/v1/public/active-grades').forEach((r) =>
        r.flush({ success: true, data: { activeGrades: ['SEC_3'], curriculaTracks: [] } })
      );
      httpTestingController.expectOne('/api/v1/units?curriculum=EGYPTIAN&gradeLevel=SEC_3&term=TERM_2').flush({
        success: true,
        data: []
      });
      httpTestingController.expectOne('/api/v1/admin/assessments?curriculum=EGYPTIAN&gradeLevel=SEC_3&academicTerm=TERM_2').flush({
        success: true,
        data: [
          {
            _id: 'asm_term2_preview',
            title_ar: 'كويز الترم الثاني',
            title_en: 'Term 2 Quiz',
            curriculum: 'EGYPTIAN',
            grade_level: 'SEC_3',
            academic_term: 'TERM_2',
            assessment_type: 'QUIZ',
            time_limit_minutes: 20,
            is_published: true,
            questions: [
              { _id: 'qt2', order: 1, question_type: 'MCQ', question_text: 'سؤال ترم 2', options: ['1', '2', '3', '4'], correct_option_index: 0, points: 5 }
            ]
          }
        ]
      });
      fixture.detectChanges();

      const studentModal = hostEl.querySelector('[data-testid="grade-student-preview-modal"]');
      expect(studentModal).toBeTruthy();
      expect(hostEl.querySelector('[data-testid="grade-preview-active-term-badge"]')?.textContent?.trim()).toBe('الترم الثاني');

      // Switch to Quizzes tab inside Grade Student Preview and launch AssessmentPreviewModal on top
      const quizzesTabBtn: HTMLButtonElement | null = hostEl.querySelector('[data-testid="grade-preview-tab-quizzes"]');
      quizzesTabBtn?.click();
      fixture.detectChanges();

      const quizOpenBtn: HTMLButtonElement | null = hostEl.querySelector('[data-testid="grade-preview-quiz-open-btn"]');
      expect(quizOpenBtn).toBeTruthy();
      quizOpenBtn?.click();
      fixture.detectChanges();

      const updatedDeferBlocks = await fixture.getDeferBlocks();
      for (const block of updatedDeferBlocks) {
        await block.render(DeferBlockState.Complete);
      }
      fixture.detectChanges();

      const asmModal = hostEl.querySelector('[data-testid="assessment-preview-modal-container"]');
      expect(asmModal).toBeTruthy();
      expect(asmModal?.textContent).toContain('كويز الترم الثاني');
      expect(component.isStudentPreviewOpen()).toBeTrue();

      // Close AssessmentPreviewModal -> GradeStudentPreviewModal remains open underneath
      const asmCloseBtn: HTMLButtonElement | null = asmModal?.querySelector('button[title="إغلاق المعاينة"]') || null;
      asmCloseBtn?.click();
      fixture.detectChanges();
      expect(component.isPreviewModalOpen()).toBeFalse();
      expect(component.isStudentPreviewOpen()).toBeTrue();

      const closeBtn: HTMLButtonElement | null = hostEl.querySelector('[data-testid="grade-preview-close-btn"]');
      closeBtn?.click();
      fixture.detectChanges();
      expect(component.isStudentPreviewOpen()).toBeFalse();
    });

    it('should render block-level layout hosts and concise Save label on Active Grades panel', () => {
      const hostEl: HTMLElement = fixture.nativeElement;
      const filterBarHost = hostEl.querySelector('app-admin-curriculum-filter-bar') as HTMLElement | null;
      const gradesHost = hostEl.querySelector('app-active-grades-manager') as HTMLElement | null;
      const saveBtn = hostEl.querySelector('[data-testid="active-grades-save-btn"]') as HTMLButtonElement | null;

      expect(filterBarHost).toBeTruthy();
      expect(gradesHost).toBeTruthy();
      expect(getComputedStyle(filterBarHost!).display).toBe('block');
      expect(getComputedStyle(gradesHost!).display).toBe('block');

      expect(saveBtn?.textContent?.trim()).toBe('حفظ');

      const langSvc = component.langService;
      langSvc.setLanguage('en');
      fixture.detectChanges();
      expect(saveBtn?.textContent?.trim()).toBe('Save');
      langSvc.setLanguage('ar');
      fixture.detectChanges();
    });
  });

  describe('Incremental See More (+4) pagination for unit assessments', () => {
    function buildUnitWithAssessments(count: number): UnitPackageAdminItem {
      const assessments: AssessmentAdminItem[] = Array.from({ length: count }, (_, idx) => ({
        id: `asm_${idx + 1}`,
        unitId: 'unit_see_more',
        titleAr: `كويز رقم ${idx + 1}`,
        type: 'QUIZ',
        durationMinutes: 15,
        passPercentage: 60,
        maxAttempts: 2,
        calculatorType: 'NONE',
        questions: [],
        submissionsCount: 0,
        isPublished: true
      }));
      return {
        id: 'unit_see_more',
        titleAr: 'وحدة التفاضل',
        titleEn: 'Calculus Unit',
        type: 'STUDY_UNIT',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_3',
        term: 'TERM_1',
        priceEgp: 150,
        isPublished: true,
        order: 1,
        lectures: [],
        assessments
      };
    }

    it('should show 4 unit assessments initially and reveal 4 more on each See More click', () => {
      fixture.componentRef.setInput('units', [buildUnitWithAssessments(10)]);
      fixture.detectChanges();

      const hostEl: HTMLElement = fixture.nativeElement;
      expect(component.getVisibleAssessments(component.units()[0]).length).toBe(4);
      expect(hostEl.textContent).toContain('كويز رقم 4');
      expect(hostEl.textContent).not.toContain('كويز رقم 5');

      const seeMoreBtn = hostEl.querySelector('[data-testid="unit-assessments-see-more-btn"]') as HTMLButtonElement | null;
      expect(seeMoreBtn).toBeTruthy();
      seeMoreBtn!.click();
      fixture.detectChanges();

      expect(component.getVisibleAssessments(component.units()[0]).length).toBe(8);
      expect(hostEl.textContent).toContain('كويز رقم 8');
      expect(hostEl.textContent).not.toContain('كويز رقم 9');

      const seeMoreBtn2 = hostEl.querySelector('[data-testid="unit-assessments-see-more-btn"]') as HTMLButtonElement | null;
      expect(seeMoreBtn2).toBeTruthy();
      seeMoreBtn2!.click();
      fixture.detectChanges();

      expect(component.getVisibleAssessments(component.units()[0]).length).toBe(10);
      expect(hostEl.textContent).toContain('كويز رقم 10');
      expect(hostEl.querySelector('[data-testid="unit-assessments-see-more-btn"]')).toBeNull();

      const showLessBtn = hostEl.querySelector('[data-testid="unit-assessments-show-less-btn"]') as HTMLButtonElement | null;
      expect(showLessBtn).toBeTruthy();
      showLessBtn!.click();
      fixture.detectChanges();

      expect(component.getVisibleAssessments(component.units()[0]).length).toBe(4);
      expect(hostEl.textContent).not.toContain('كويز رقم 5');
    });

    it('should not render See More button when a unit has 4 or fewer assessments', () => {
      fixture.componentRef.setInput('units', [buildUnitWithAssessments(4)]);
      fixture.detectChanges();

      const hostEl: HTMLElement = fixture.nativeElement;
      expect(component.getVisibleAssessments(component.units()[0]).length).toBe(4);
      expect(hostEl.querySelector('[data-testid="unit-assessments-see-more-btn"]')).toBeNull();
      expect(hostEl.querySelector('[data-testid="unit-assessments-show-less-btn"]')).toBeNull();
    });
  });

  describe('Gulf Shared Grades Consistency & Inside/Outside Sync', () => {
    function buildPollutedGulfTrack() {
      return {
        code: 'GULF' as const,
        nameAr: 'المنهج الخليجي',
        nameEn: 'Gulf Curriculum',
        grades: [
          { code: 'GRADE_10', titleAr: 'الصف العاشر', titleEn: 'Grade 10', isCustom: false, order: 1 },
          { code: 'GRADE_1', titleAr: 'الصف الأول الابتدائي (السعودية)', titleEn: 'Grade 1 (Primary — KSA)', countryCode: 'SA', isCustom: true, stageCode: 'OTHER', order: 2 },
          { code: 'GRADE_2', titleAr: 'الصف الثاني الابتدائي (السعودية)', titleEn: 'Grade 2 (Primary — KSA)', countryCode: 'SA', isCustom: true, stageCode: 'OTHER', order: 3 },
          { code: 'GRADE_3', titleAr: 'الصف الثالث الابتدائي (السعودية)', titleEn: 'Grade 3 (Primary — KSA)', countryCode: 'SA', isCustom: true, stageCode: 'OTHER', order: 4 },
          { code: 'GRADE_4', titleAr: 'الصف الرابع الابتدائي (السعودية)', titleEn: 'Grade 4 (Primary — KSA)', countryCode: 'SA', isCustom: true, stageCode: 'OTHER', order: 5 },
          { code: 'GRADE_5', titleAr: 'الصف الخامس الابتدائي (السعودية)', titleEn: 'Grade 5 (Primary — KSA)', countryCode: 'SA', isCustom: true, stageCode: 'OTHER', order: 6 },
          { code: 'GRADE_6', titleAr: 'الصف السادس الابتدائي (السعودية)', titleEn: 'Grade 6 (Primary — KSA)', countryCode: 'SA', isCustom: true, stageCode: 'OTHER', order: 7 },
          { code: 'GRADE_7', titleAr: 'الصف الأول المتوسط (السعودية)', titleEn: 'Grade 7 (1st Intermediate — KSA)', countryCode: 'SA', isCustom: true, stageCode: 'OTHER', order: 8 },
          { code: 'GRADE_8', titleAr: 'الصف الثاني المتوسط (السعودية)', titleEn: 'Grade 8 (2nd Intermediate — KSA)', countryCode: 'SA', isCustom: true, stageCode: 'OTHER', order: 9 },
          { code: 'GRADE_9', titleAr: 'الصف التاسع - متقدم ريفيل', titleEn: 'Grade 9 reveal', countryCode: 'AE', isCustom: true, stageCode: 'CYCLE_3', order: 10 },
          { code: 'GRADE_11', titleAr: 'الصف الثاني الثانوي (السعودية)', titleEn: 'Grade 11 (2nd Secondary — KSA)', countryCode: 'SA', isCustom: true, stageCode: 'OTHER', order: 11 },
          { code: 'GRADE_12', titleAr: 'الصف الثالث الثانوي (السعودية)', titleEn: 'Grade 12 (3rd Secondary — KSA)', countryCode: 'SA', isCustom: true, stageCode: 'OTHER', order: 12 },
          { code: 'CUSTOM_SA_QUDURAT', titleAr: 'قدرات السعودية', titleEn: 'Saudi Qudurat', countryCode: 'SA', isCustom: true, stageCode: 'OTHER', order: 13 },
          { code: 'CUSTOM_GULF_SHARED', titleAr: 'تأسيس خليجي مشترك', titleEn: 'Shared Gulf Foundation', isCustom: true, stageCode: 'OTHER', order: 14 }
        ]
      };
    }

    it('shows all 12 canonical Gulf grades across AE/QA/KW/SA without duplicates even when polluted with countryCode SA', () => {
      const catalog = TestBed.inject(AdminCurriculumCatalogService);
      const pollutedTrack = buildPollutedGulfTrack();
      component.gradesStore.allCurriculaTracks.update((tracks) =>
        tracks.map((t) => (t.code === 'GULF' ? pollutedTrack : t))
      );
      catalog.syncActiveGradesAndTracks(['GRADE_10', 'GRADE_9', 'GRADE_11', 'GRADE_12'], component.allCurriculaTracks());

      // Inside modal: UAE sees all 12 canonical + shared custom (13), NOT Saudi-only custom
      component.selectModalGulfCountry('AE');
      const aeModal = component.getDisplayedGradesForTrack(pollutedTrack);
      expect(aeModal.length).toBe(13);
      expect(new Set(aeModal.map((g) => g.code)).size).toBe(13);
      expect(aeModal.some((g) => g.code === 'CUSTOM_SA_QUDURAT')).toBeFalse();
      expect(aeModal.some((g) => g.code === 'CUSTOM_GULF_SHARED')).toBeTrue();
      expect(aeModal.find((g) => g.code === 'GRADE_9')?.titleAr).toBe('الصف التاسع - متقدم ريفيل');
      expect(aeModal.find((g) => g.code === 'GRADE_11')?.titleAr).toContain('الإمارات');
      expect(aeModal.find((g) => g.code === 'GRADE_11')?.titleAr).not.toContain('السعودية');

      // Outside catalog & filter dropdown match inside exactly
      const aeOutside = catalog.resolveGradesForCurriculum('GULF', 'AE', 'AMERICAN_CURRICULUM');
      expect(aeOutside.map((g) => g.code)).toEqual(aeModal.map((g) => g.code));
      expect(catalog.getGradeLabel('GRADE_9', 'GULF', 'AE')).toBe('الصف التاسع - متقدم ريفيل');
      expect(catalog.getGradeLabel('GRADE_9', 'GULF', 'SA')).toContain('السعودية');

      // Saudi sees all 12 canonical + Saudi custom + shared custom (14)
      component.selectModalGulfCountry('SA');
      const saModal = component.getDisplayedGradesForTrack(pollutedTrack);
      expect(saModal.length).toBe(14);
      expect(saModal.find((g) => g.code === 'GRADE_9')?.titleAr).toContain('السعودية');
      expect(saModal.some((g) => g.code === 'CUSTOM_SA_QUDURAT')).toBeTrue();

      // Overview and component.gradeOptions match without duplicates
      component.gradesStore.overviewGulfCountry.set('AE');
      expect(component.getOverviewGradesForTrack(pollutedTrack).map((g) => g.code)).toEqual(aeModal.map((g) => g.code));
      component.selectGulfCountry('AE');
      fixture.componentRef.setInput('selectedCurriculum', 'GULF');
      expect(component.gradesStore.getGradeOptionsForCurriculum('GULF').map((g) => g.code)).toEqual(aeModal.map((g) => g.code));
    });

    it('saves uncustomized canonical Gulf grade as shared (isCustom: false, no countryCode, canonical stage)', () => {
      const httpCtrl = TestBed.inject(HttpTestingController);
      httpCtrl.match('/api/v1/public/active-grades').forEach((r) => r.flush({ success: true, data: {} }));

      component.selectModalGulfCountry('SA');
      component.openAddGrade('GULF');
      component.onModalAddGradeCountryChange('SA');
      component.onModalGradeChange('GRADE_11');
      component.saveGradeModal();

      const putReq = httpCtrl.expectOne('/api/v1/admin/cms-config/active-grades');
      putReq.flush({ success: true, data: {} });

      const gulfTrack = component.allCurriculaTracks().find((t) => t.code === 'GULF')!;
      const saved = gulfTrack.grades.find((g) => g.code === 'GRADE_11')!;
      expect(saved.isCustom).toBeFalse();
      expect(saved.countryCode).toBeUndefined();
      expect(saved.stageCode).toBe('SECONDARY');
      expect(saved.stageAr).not.toBe('صفوف دراسية أخرى');
      httpCtrl.verify();
    });

    it('warns before deleting a Gulf grade, syncs deletion outside immediately, switches selected grade, and restores on re-add', () => {
      const httpCtrl = TestBed.inject(HttpTestingController);
      httpCtrl.match('/api/v1/public/active-grades').forEach((r) => r.flush({ success: true, data: {} }));
      const catalog = TestBed.inject(AdminCurriculumCatalogService);
      catalog.syncActiveGradesAndTracks(['GRADE_12', 'GRADE_11', 'GRADE_10'], component.allCurriculaTracks());

      fixture.componentRef.setInput('selectedCurriculum', 'GULF');
      fixture.componentRef.setInput('selectedGrade', 'GRADE_11');
      fixture.detectChanges();
      const emittedGrades: string[] = [];
      component.gradeChange.subscribe((g) => emittedGrades.push(g));

      component.selectModalGulfCountry('SA');
      component.gradesStore.deleteGrade('GULF', 'GRADE_11');
      expect(component.confirmDialog().isOpen).toBeTrue();
      expect(component.confirmDialog().title).toContain('إخفاء');
      expect(component.confirmDialog().message).toContain('دول الخليج الأربع');
      expect(component.confirmDialog().message).toContain('وحداته واختباراته');

      component.proceedConfirm();
      const delPut = httpCtrl.expectOne('/api/v1/admin/cms-config/active-grades');
      delPut.flush({ success: true, data: {} });

      // Both inside and outside immediately omit GRADE_11 across SA and AE
      expect(catalog.resolveGradesForCurriculum('GULF', 'SA', 'AMERICAN_CURRICULUM').some((g) => g.code === 'GRADE_11')).toBeFalse();
      expect(catalog.resolveGradesForCurriculum('GULF', 'AE', 'AMERICAN_CURRICULUM').some((g) => g.code === 'GRADE_11')).toBeFalse();
      expect(component.gradesStore.getGradeOptionsForCurriculum('GULF').some((g) => g.code === 'GRADE_11')).toBeFalse();
      expect(emittedGrades[emittedGrades.length - 1]).toBe('GRADE_12');

      // Re-adding GRADE_11 restores it outside immediately across all Gulf countries
      component.openAddGrade('GULF');
      component.onModalAddGradeCountryChange('SA');
      component.onModalGradeChange('GRADE_11');
      component.saveGradeModal();
      const addPut = httpCtrl.expectOne('/api/v1/admin/cms-config/active-grades');
      addPut.flush({ success: true, data: {} });

      expect(catalog.resolveGradesForCurriculum('GULF', 'SA', 'AMERICAN_CURRICULUM').some((g) => g.code === 'GRADE_11')).toBeTrue();
      expect(catalog.resolveGradesForCurriculum('GULF', 'AE', 'AMERICAN_CURRICULUM').some((g) => g.code === 'GRADE_11')).toBeTrue();
      httpCtrl.verify();
    });

    it('renders Gulf shared-grade warning notices inside the Advanced Studio and Add/Edit Grade modal', () => {
      component.openGradesModal();
      fixture.detectChanges();
      const hostEl: HTMLElement = fixture.nativeElement;
      const notice = hostEl.querySelector('[data-testid="gulf-shared-grades-notice"]') as HTMLElement | null;
      expect(notice).toBeTruthy();
      expect(notice?.textContent).toContain('مشتركة بين دول الخليج الأربع');

      component.openAddGrade('GULF');
      component.onModalAddGradeCountryChange('AE');
      component.onModalGradeChange('GRADE_11');
      fixture.detectChanges();
      const modalWarning = hostEl.querySelector('[data-testid="gulf-modal-shared-warning"]') as HTMLElement | null;
      expect(modalWarning).toBeTruthy();
      expect(modalWarning?.textContent).toContain('الإمارات');
    });

    it('preserves AE custom title when editing/saving GRADE_9 from SA, supports independent per-country overrides, and removes only reset country', () => {
      const httpCtrl = TestBed.inject(HttpTestingController);
      httpCtrl.match('/api/v1/public/active-grades').forEach((r) => r.flush({ success: true, data: {} }));
      const catalog = TestBed.inject(AdminCurriculumCatalogService);
      const pollutedTrack = buildPollutedGulfTrack();
      component.gradesStore.allCurriculaTracks.update((tracks) =>
        tracks.map((t) => (t.code === 'GULF' ? pollutedTrack : t))
      );

      // Verify per-country stageCode normalization (AE -> CYCLE_3, SA -> INTERMEDIATE)
      const gulfBefore = component.allCurriculaTracks().find((t) => t.code === 'GULF')!;
      component.selectModalGulfCountry('SA');
      const saViewBefore = component.getDisplayedGradesForTrack(gulfBefore).find((g) => g.code === 'GRADE_9')!;
      expect(saViewBefore.stageCode).toBe('INTERMEDIATE');
      expect(saViewBefore.titleAr).toContain('السعودية');
      component.selectModalGulfCountry('AE');
      const aeViewBefore = component.getDisplayedGradesForTrack(gulfBefore).find((g) => g.code === 'GRADE_9')!;
      expect(aeViewBefore.stageCode).toBe('CYCLE_3');
      expect(aeViewBefore.titleAr).toBe('الصف التاسع - متقدم ريفيل');

      // 1. Open Edit on GRADE_9 from SA tab and click Save WITHOUT changing title -> AE override MUST survive!
      component.selectModalGulfCountry('SA');
      component.openEditGrade('GULF', saViewBefore);
      component.saveGradeModal();
      httpCtrl.expectOne('/api/v1/admin/cms-config/active-grades').flush({ success: true, data: {} });

      let gulf = component.allCurriculaTracks().find((t) => t.code === 'GULF')!;
      expect(gulf.grades.find((g) => g.code === 'GRADE_9')?.countryTitles?.AE?.titleAr).toBe('الصف التاسع - متقدم ريفيل');
      expect(gulf.grades.find((g) => g.code === 'GRADE_9')?.countryTitles?.SA).toBeUndefined();

      // 2. Customize GRADE_9 on SA -> BOTH AE and SA have independent titles; QA/KW stay canonical
      component.selectModalGulfCountry('SA');
      component.openEditGrade('GULF', component.getDisplayedGradesForTrack(gulf).find((g) => g.code === 'GRADE_9')!);
      component.gradeModal.update((s) => ({ ...s, titleAr: 'ثالث متوسط مسار مطور', titleEn: 'Grade 9 Enhanced SA' }));
      component.saveGradeModal();
      httpCtrl.expectOne('/api/v1/admin/cms-config/active-grades').flush({ success: true, data: {} });

      gulf = component.allCurriculaTracks().find((t) => t.code === 'GULF')!;
      component.selectModalGulfCountry('SA');
      expect(component.getDisplayedGradesForTrack(gulf).find((g) => g.code === 'GRADE_9')?.titleAr).toBe('ثالث متوسط مسار مطور');
      component.selectModalGulfCountry('AE');
      expect(component.getDisplayedGradesForTrack(gulf).find((g) => g.code === 'GRADE_9')?.titleAr).toBe('الصف التاسع - متقدم ريفيل');
      component.selectModalGulfCountry('QA');
      expect(component.getDisplayedGradesForTrack(gulf).find((g) => g.code === 'GRADE_9')?.titleAr).toContain('قطر');
      component.selectModalGulfCountry('KW');
      expect(component.getDisplayedGradesForTrack(gulf).find((g) => g.code === 'GRADE_9')?.titleAr).toContain('الكويت');

      // 3. Re-selecting GRADE_9 in Add modal for AE prefills AE's existing custom title
      component.openAddGrade('GULF');
      component.onModalAddGradeCountryChange('AE');
      component.onModalGradeChange('GRADE_9');
      expect(component.gradeModal().titleAr).toBe('الصف التاسع - متقدم ريفيل');

      // 4. Resetting AE back to canonical clears AE override while keeping SA override
      const aeCanon = findGulfCountry('AE')!.grades.find((g) => g.code === 'GRADE_9')!;
      component.selectModalGulfCountry('AE');
      component.openEditGrade('GULF', component.getDisplayedGradesForTrack(gulf).find((g) => g.code === 'GRADE_9')!);
      component.gradeModal.update((s) => ({ ...s, titleAr: aeCanon.titleAr, titleEn: aeCanon.titleEn }));
      component.saveGradeModal();
      httpCtrl.expectOne('/api/v1/admin/cms-config/active-grades').flush({ success: true, data: {} });

      gulf = component.allCurriculaTracks().find((t) => t.code === 'GULF')!;
      expect(gulf.grades.find((g) => g.code === 'GRADE_9')?.countryTitles?.AE).toBeUndefined();
      expect(gulf.grades.find((g) => g.code === 'GRADE_9')?.countryTitles?.SA?.titleAr).toBe('ثالث متوسط مسار مطور');
      expect(catalog.resolveGradesForCurriculum('GULF', 'AE', 'AMERICAN_CURRICULUM').find((g) => g.code === 'GRADE_9')?.titleAr).toContain('الإمارات');
      expect(catalog.resolveGradesForCurriculum('GULF', 'SA', 'AMERICAN_CURRICULUM').find((g) => g.code === 'GRADE_9')?.titleAr).toBe('ثالث متوسط مسار مطور');
      httpCtrl.verify();
    });

    it('surfaces per-country Gulf titles and shared custom grades on student discovery & landing cards without cross-country leaks', () => {
      const discovery = TestBed.inject(PublicDiscoveryService);
      const pollutedTrack = buildPollutedGulfTrack();
      // Attach explicit countryTitles.AE on GRADE_9 and mis-tagged legacy UAE title on GRADE_12 under SA
      const gulfWithOverrides = {
        ...pollutedTrack,
        grades: pollutedTrack.grades.map((g) =>
          g.code === 'GRADE_9'
            ? { ...g, countryTitles: { AE: { titleAr: 'الصف التاسع - متقدم ريفيل', titleEn: 'Grade 9 reveal' } } }
            : g.code === 'GRADE_12'
              ? { ...g, titleAr: 'الصف الثاني عشر - الحلقة 3 (الإمارات)', countryCode: 'SA', isCustom: true }
              : g
        )
      };
      const tracks = [
        gulfWithOverrides,
        {
          code: 'INTERNATIONAL' as const,
          nameAr: 'المناهج الدولية',
          nameEn: 'International',
          grades: [{ code: 'CUSTOM_INTL_SHARED', titleAr: 'تأسيس دولي مشترك', titleEn: 'Shared Intl', isCustom: true }]
        }
      ];
      discovery.syncActiveGradesAndTracks(['GRADE_9', 'GRADE_10', 'CUSTOM_GULF_SHARED', 'CUSTOM_INTL_SHARED'], tracks as any);

      const aeStudent = discovery.getAvailableGradesForCurriculum('GULF', false, 'AE');
      const saStudent = discovery.getAvailableGradesForCurriculum('GULF', false, 'SA');
      expect(aeStudent.find((g) => g.code === 'GRADE_9')?.titleAr).toBe('الصف التاسع - متقدم ريفيل');
      expect(saStudent.find((g) => g.code === 'GRADE_9')?.titleAr).toContain('السعودية');
      expect(saStudent.find((g) => g.code === 'GRADE_12')?.titleAr).toContain('السعودية');
      expect(aeStudent.some((g) => g.code === 'CUSTOM_GULF_SHARED')).toBeTrue();
      expect(aeStudent.some((g) => g.code === 'CUSTOM_SA_QUDURAT')).toBeFalse();
      expect(discovery.getAvailableGradesForCurriculum('INTERNATIONAL', false, 'AMERICAN_CURRICULUM').some((g) => g.code === 'CUSTOM_INTL_SHARED')).toBeTrue();

      const cards = buildCurriculumUiCards([], tracks as any, (c) => ['GRADE_9', 'GRADE_10'].includes(c));
      const gulfCard = cards.find((c) => c.code === 'GULF');
      const aeCountry = findGulfCountry('AE')!;
      const saCountry = findGulfCountry('SA')!;
      const aeStageGrades = resolveGulfStageGrades(gulfCard, aeCountry, aeCountry.stages[0], 'ALL', (c) => c === 'GRADE_9');
      const saStageGrades = resolveGulfStageGrades(gulfCard, saCountry, saCountry.stages[1], 'ALL', (c) => c === 'GRADE_9');
      expect(aeStageGrades.find((g) => g.code === 'GRADE_9')?.titleAr).toBe('الصف التاسع - متقدم ريفيل');
      expect(saStageGrades.find((g) => g.code === 'GRADE_9')?.titleAr).toContain('السعودية');
    });

    it('rolls back deleteGrade on HTTP error, preserves shared activeGrades across tracks, and emits empty code when deleting last grade', () => {
      const httpCtrl = TestBed.inject(HttpTestingController);
      httpCtrl.match('/api/v1/public/active-grades').forEach((r) => r.flush({ success: true, data: {} }));

      component.gradesStore.allCurriculaTracks.update((tracks) =>
        tracks.map((t) =>
          t.code === 'GULF'
            ? { ...t, grades: [{ code: 'GRADE_11', titleAr: 'حادي عشر' }] }
            : t.code === 'AMERICAN'
              ? { ...t, grades: [...t.grades, { code: 'GRADE_11', titleAr: 'Grade 11 US' }] }
              : t
        )
      );
      component.gradesStore.activeGrades.set(['GRADE_11', 'SAT_MATH']);
      fixture.componentRef.setInput('selectedCurriculum', 'GULF');
      fixture.componentRef.setInput('selectedGrade', 'GRADE_11');
      fixture.detectChanges();

      const emittedGrades: string[] = [];
      component.gradeChange.subscribe((g) => emittedGrades.push(g));

      // 1. Failing DELETE PUT must roll back both tracks & activeGrades without emitting gradeChange
      component.gradesStore.deleteGrade('GULF', 'GRADE_11');
      component.proceedConfirm();
      httpCtrl.expectOne('/api/v1/admin/cms-config/active-grades').flush(
        { message: 'Server error' },
        { status: 500, statusText: 'Internal Server Error' }
      );
      expect(component.allCurriculaTracks().find((t) => t.code === 'GULF')?.grades.length).toBe(1);
      expect(component.activeGrades()).toContain('GRADE_11');
      expect(emittedGrades.length).toBe(0);

      // 2. Successful DELETE of last GULF grade emits '' and preserves GRADE_11 in activeGrades because AMERICAN still has it
      component.gradesStore.deleteGrade('GULF', 'GRADE_11');
      component.proceedConfirm();
      httpCtrl.expectOne('/api/v1/admin/cms-config/active-grades').flush({ success: true, data: {} });
      expect(component.allCurriculaTracks().find((t) => t.code === 'GULF')?.grades.length).toBe(0);
      expect(component.activeGrades()).toContain('GRADE_11');
      expect(emittedGrades).toEqual(['']);

      // 3. loadActiveGrades syncs catalog.activeGrades even when curriculaTracks is empty
      const catalog = TestBed.inject(AdminCurriculumCatalogService);
      component.loadActiveGrades();
      httpCtrl.expectOne('/api/v1/public/active-grades').flush({
        success: true,
        data: { activeGrades: ['SEC_3', 'GRADE_12'], curriculaTracks: [] }
      });
      expect(catalog.activeGrades()).toEqual(['SEC_3', 'GRADE_12']);
      httpCtrl.verify();
    });
  });

  describe('Curriculum Studio Assessment Publish/Draft Controls', () => {
    it('renders Draft/Published badge & toggle button, blocks empty quiz publish, and patches is_published cleanly', () => {
      const httpCtrl = TestBed.inject(HttpTestingController);
      httpCtrl.match('/api/v1/public/active-grades').forEach((r) => r.flush({ success: true, data: {} }));

      const draftQuiz: AssessmentAdminItem = {
        id: 'asm_cur_pub_1',
        unitId: 'unit_pub_1',
        lectureId: null,
        titleAr: 'كويز الجبر المجدول',
        titleEn: 'Scheduled Algebra Quiz',
        type: 'QUIZ',
        calculatorType: 'NONE',
        durationMinutes: 20,
        isPublished: false,
        isFree: false,
        submissionsCount: 0,
        questions: [
          {
            id: 'q1',
            order: 1,
            type: 'MCQ',
            textAr: '1 + 1 = ?',
            options: ['1', '2', '3', '4'],
            correctOptionIndex: 1,
            points: 5
          }
        ]
      };
      const emptyDraftQuiz: AssessmentAdminItem = {
        ...draftQuiz,
        id: 'asm_cur_empty_2',
        titleAr: 'كويز فارغ',
        questions: []
      };
      const unit: UnitPackageAdminItem = {
        id: 'unit_pub_1',
        order: 1,
        titleAr: 'الوحدة الأولى',
        titleEn: 'Unit 1',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_3',
        term: 'TERM_1',
        type: 'STUDY_UNIT',
        isPublished: true,
        priceEgp: 200,
        lectures: [],
        assessments: [draftQuiz, emptyDraftQuiz]
      };

      const emittedUnits: UnitPackageAdminItem[] = [];
      component.unitUpdated.subscribe((updated: UnitPackageAdminItem) => emittedUnits.push(updated));
      fixture.componentRef.setInput('units', [unit]);
      fixture.detectChanges();

      const host: HTMLElement = fixture.nativeElement;
      const badges = host.querySelectorAll('[data-testid="curriculum-asm-publish-badge"]');
      const toggles = host.querySelectorAll('[data-testid="curriculum-asm-publish-toggle"]');
      expect(badges.length).toBe(2);
      expect(toggles.length).toBe(2);
      expect(badges[0]?.textContent).toContain('مسودة');

      // 1. Empty quiz publish is blocked before any HTTP call
      component.toggleAssessmentPublish(unit, emptyDraftQuiz);
      expect(component.confirmDialog().isOpen).toBeFalse();
      httpCtrl.expectNone('/api/v1/admin/assessments/asm_cur_empty_2');

      // 2. Non-empty quiz opens confirm dialog and patches is_published: true on confirmation
      component.toggleAssessmentPublish(unit, draftQuiz);
      expect(component.confirmDialog().isOpen).toBeTrue();
      component.proceedConfirm();

      const req = httpCtrl.expectOne('/api/v1/admin/assessments/asm_cur_pub_1');
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({ is_published: true });
      req.flush({ success: true, data: { _id: 'asm_cur_pub_1', is_published: true } });

      expect(emittedUnits.length).toBe(1);
      expect(emittedUnits[0].assessments[0].isPublished).toBeTrue();
      httpCtrl.verify();
    });
  });
});

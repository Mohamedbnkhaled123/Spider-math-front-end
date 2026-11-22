import { optimizeCloudinaryUrl } from '@core/utils/cloudinary-url.util';
import {
  ACADEMIC_TERM_CODES,
  CURRICULUM_CODES,
  IAdminAssessmentQuestion,
  ISolutionImageItem,
  IStudentAssessmentQuestion
} from '@core/models';

describe('Phase 1 Core Foundation (@core/* path aliases & cloudinary-url.util)', () => {
  it('should resolve canonical domain constants from @core/models barrel', () => {
    expect(CURRICULUM_CODES).toEqual(['EGYPTIAN', 'GULF', 'INTERNATIONAL', 'AMERICAN']);
    expect(ACADEMIC_TERM_CODES).toEqual(['TERM_1', 'TERM_2']);
  });

  it('should type-check role-isolated assessment questions and canonical ISolutionImageItem', () => {
    const adminQ: IAdminAssessmentQuestion = {
      id: 'q1',
      order: 1,
      type: 'MCQ',
      textAr: '2 + 2 = ?',
      options: ['3', '4'],
      correctOptionIndex: 1,
      points: 1
    };
    const studentQ: IStudentAssessmentQuestion = {
      id: 'q1',
      order: 1,
      type: 'MCQ',
      textAr: '2 + 2 = ?',
      textEn: '2 + 2 = ?',
      options: [{ optionIndex: 0, textAr: '3', textEn: '3' }],
      points: 1,
      requiresDesmos: false
    };
    const img: ISolutionImageItem = {
      imageUrl: 'https://res.cloudinary.com/demo/image/upload/sample.webp',
      rotationDeg: 90
    };

    expect(adminQ.correctOptionIndex).toBe(1);
    expect(studentQ.requiresDesmos).toBeFalse();
    expect(img.rotationDeg).toBe(90);
  });

  it('should inject f_auto,q_auto,w_<maxWidth>,c_limit into Cloudinary delivery URLs', () => {
    const raw = 'https://res.cloudinary.com/demo/image/upload/v123/folder/img.png';
    expect(optimizeCloudinaryUrl(raw, 800)).toBe(
      'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_800,c_limit/v123/folder/img.png'
    );
  });

  it('should leave already-optimized or non-Cloudinary URLs untouched', () => {
    const already = 'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto/sample.webp';
    const external = 'https://example.com/image.png';

    expect(optimizeCloudinaryUrl(already)).toBe(already);
    expect(optimizeCloudinaryUrl(external)).toBe(external);
    expect(optimizeCloudinaryUrl('')).toBe('');
  });
});

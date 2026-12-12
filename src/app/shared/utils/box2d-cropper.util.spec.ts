import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import {
  cropBoundingBoxToBlob,
  applyBoundingBoxPadding,
  uploadBlobToCloudinary
} from './box2d-cropper.util';

describe('box2d-cropper.util', () => {
  it('should apply tight default safety padding and clamp to 0..1000', () => {
    // Default tight padding: 2% ratio, min 4 units
    // Box: [200, 200, 400, 400] (w=200, h=200) -> 2% = 4 units
    const tightDefault = applyBoundingBoxPadding([200, 200, 400, 400]);
    expect(tightDefault).toEqual([196, 196, 404, 404]);

    // Explicit 6% padding = 12 units
    const padded = applyBoundingBoxPadding([200, 200, 400, 400], 0.06);
    expect(padded[0]).toBe(188); // 200 - 12
    expect(padded[1]).toBe(188); // 200 - 12
    expect(padded[2]).toBe(412); // 400 + 12
    expect(padded[3]).toBe(412); // 400 + 12

    // Clamping at boundary: [0, 0, 990, 990]
    const clamped = applyBoundingBoxPadding([0, 0, 990, 990], 0.1);
    expect(clamped[0]).toBe(0);
    expect(clamped[1]).toBe(0);
    expect(clamped[2]).toBe(1000);
    expect(clamped[3]).toBe(1000);
  });
  it('should crop a bounding box accurately from an HTMLCanvasElement', async () => {
    // Create a 1000x1000 test canvas
    const canvas = document.createElement('canvas');
    canvas.width = 1000;
    canvas.height = 1000;
    const ctx = canvas.getContext('2d');
    expect(ctx).toBeTruthy();

    if (ctx) {
      ctx.fillStyle = '#C49A45'; // Gold
      ctx.fillRect(100, 100, 400, 300);
    }

    // box_2d is [ymin, xmin, ymax, xmax] -> [100, 100, 400, 500] (w=400, h=300)
    const result = await cropBoundingBoxToBlob(canvas, [100, 100, 400, 500]);

    expect(result).toBeDefined();
    expect(result.width).toBe(400);
    expect(result.height).toBe(300);
    expect(result.blob).toBeInstanceOf(Blob);
    expect(result.dataUrl).toContain('data:image/');
    expect(result.sizeKb).toBeLessThanOrEqual(150); // <= 150KB budget
  });

  it('should safely clamp out-of-bounds bounding boxes', async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 500;
    canvas.height = 500;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillRect(0, 0, 500, 500);
    }

    // Coordinates beyond 1000 or negative
    const result = await cropBoundingBoxToBlob(canvas, [-50, -20, 1200, 1500]);

    expect(result).toBeDefined();
    expect(result.width).toBeLessThanOrEqual(500);
    expect(result.height).toBeLessThanOrEqual(500);
    expect(result.sizeKb).toBeLessThanOrEqual(150);
  });

  it('should normalize inverted bounding box coordinates automatically', async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1000;
    canvas.height = 1000;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillRect(100, 100, 300, 300);
    }

    // Inverted coordinates: ymin=400, ymax=100, xmin=500, xmax=200
    const result = await cropBoundingBoxToBlob(canvas, [400, 500, 100, 200]);

    expect(result).toBeDefined();
    expect(result.width).toBe(300);
    expect(result.height).toBe(300);
    expect(result.blob).toBeInstanceOf(Blob);
  });

  it('should reject zero-area bounding boxes by throwing an error', async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 500;
    canvas.height = 500;

    // xmin === xmax
    await expectAsync(cropBoundingBoxToBlob(canvas, [100, 200, 300, 200])).toBeRejectedWithError(
      /Bounding box has zero or negative area/
    );

    // ymin === ymax
    await expectAsync(cropBoundingBoxToBlob(canvas, [200, 100, 200, 300])).toBeRejectedWithError(
      /Bounding box has zero or negative area/
    );
  });

  it('should preserve default w_960 for question uploads and support custom maxWidth 1600 override', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    const http = TestBed.inject(HttpClient);
    const httpMock = TestBed.inject(HttpTestingController);

    const fetchSpy = spyOn(window, 'fetch').and.callFake(async () =>
      new Response(
        JSON.stringify({
          secure_url: 'https://res.cloudinary.com/demo/image/upload/v123/spider/crop.webp'
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const blob = new Blob(['webp-data'], { type: 'image/webp' });

    const defaultPromise = uploadBlobToCloudinary(blob, 'question', http);
    const sig1 = httpMock.expectOne('/api/v1/assessments/upload-signature?target=question');
    sig1.flush({
      success: true,
      data: {
        signature: 's1',
        timestamp: 1700000000,
        folder: 'questions',
        apiKey: 'k1',
        cloudName: 'demo',
        uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload'
      }
    });
    const defaultUrl = await defaultPromise;
    expect(defaultUrl).toContain('w_960,c_limit');

    const hiResPromise = uploadBlobToCloudinary(blob, 'question', http, { maxWidth: 1600 });
    const sig2 = httpMock.expectOne('/api/v1/assessments/upload-signature?target=question');
    sig2.flush({
      success: true,
      data: {
        signature: 's2',
        timestamp: 1700000001,
        folder: 'questions',
        apiKey: 'k1',
        cloudName: 'demo',
        uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload'
      }
    });
    const hiResUrl = await hiResPromise;
    expect(hiResUrl).toContain('w_1600,c_limit');
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    httpMock.verify();
  });
});

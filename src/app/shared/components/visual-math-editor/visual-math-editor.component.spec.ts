import { ComponentFixture, TestBed } from '@angular/core/testing';
import { VisualMathEditorComponent } from './visual-math-editor.component';
import { parseVisualEditorNodes } from './visual-math-editor.models';

describe('VisualMathEditorComponent', () => {
  let component: VisualMathEditorComponent;
  let fixture: ComponentFixture<VisualMathEditorComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [VisualMathEditorComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(VisualMathEditorComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the single-box visual math editor', () => {
    expect(component).toBeTruthy();
    const surface = fixture.nativeElement.querySelector('[data-testid="visual-math-editor"]');
    expect(surface).toBeTruthy();
  });

  it('should render KaTeX matrices inside one box with zero raw LaTeX delimiters or \\begin{bmatrix} text visible', () => {
    const rawMatrixProblem =
      'حُلّ كل من المعادلات التالية: \\( \\begin{bmatrix} 4x \\\\ 5 \\end{bmatrix} = \\begin{bmatrix} 15 + x \\\\ 2y - 1 \\end{bmatrix} \\)';
    fixture.componentRef.setInput('value', rawMatrixProblem);
    fixture.detectChanges();

    const surface = fixture.nativeElement.querySelector('[data-testid="visual-math-editor"]') as HTMLElement;
    expect(surface).toBeTruthy();
    expect(surface.textContent).toContain('حُلّ كل من المعادلات التالية:');
    expect(surface.textContent).not.toContain('bmatrix');
    expect(surface.textContent).not.toContain('\\begin');
    expect(surface.textContent).not.toContain('\\end');
    expect(surface.textContent).not.toContain('\\(');
    expect(surface.textContent).not.toContain('\\)');
    expect(surface.textContent).not.toContain('$');

    const atoms = surface.querySelectorAll('.vme-math-atom');
    expect(atoms.length).toBe(2);
    expect(surface.querySelectorAll('.katex').length).toBe(2);

    // Clicking an atom requests editing via visual math keyboard
    let editReq: any = null;
    component.atomEditRequested.subscribe((req) => (editReq = req));
    (atoms[0] as HTMLElement).click();
    fixture.detectChanges();

    expect(editReq).toBeTruthy();
    expect(editReq.latex).toContain('\\begin{bmatrix}');
  });

  it('should update atom KaTeX visually and emit updated LaTeX behind the scenes without exposing LaTeX text', () => {
    fixture.componentRef.setInput('value', 'أوجد قيمة \\frac{3}{5}');
    fixture.detectChanges();

    let emittedVal = '';
    component.valueChange.subscribe((v) => (emittedVal = v));

    const surface = fixture.nativeElement.querySelector('[data-testid="visual-math-editor"]') as HTMLElement;
    const atomEl = surface.querySelector('.vme-math-atom') as HTMLElement;
    expect(atomEl).toBeTruthy();

    const atomId = atomEl.getAttribute('data-atom-id')!;
    component.updateAtomLatex(atomId, '\\frac{7}{9}');
    fixture.detectChanges();

    expect(emittedVal).toContain('\\frac{7}{9}');
    expect(surface.textContent).not.toContain('\\frac');
    expect(surface.textContent).not.toContain('$');
    expect(surface.textContent).toContain('7');
    expect(surface.textContent).toContain('9');
  });

  it('should decompose compound equations into LTR math runs preserving left-hand and right-hand order', () => {
    const nodes = parseVisualEditorNodes(
      'احسب \\( \\begin{bmatrix} 4x \\\\ 5 \\end{bmatrix} = \\begin{bmatrix} 15 + x \\\\ 2y - 1 \\end{bmatrix} \\)'
    );
    expect(nodes.length).toBe(2);
    expect(nodes[0]).toEqual({ kind: 'TEXT', text: 'احسب ' });
    expect(nodes[1].kind).toBe('MATH_RUN');
  });
});

import { Component, OnDestroy, OnInit } from '@angular/core';
import { from, timer, Subscription, Observable } from 'rxjs';
import { concatMap, finalize, switchMap, takeWhile } from 'rxjs/operators';
import {
  AiModelLabClass,
  AiModelLabImage,
  AiModelLabPrediction,
  AiModelLabProject,
  AiModelLabService,
  AiModelLabTrainingRun,
  AiModelLabWorkspace
} from './ai-model-lab.service';

@Component({
  selector: 'app-ai-model-lab',
  templateUrl: './ai-model-lab.component.html',
  styleUrls: ['./ai-model-lab.component.css']
})
export class AiModelLabComponent implements OnInit, OnDestroy {
  workspace: AiModelLabWorkspace | null = null;
  projects: AiModelLabProject[] = [];
  projectName = '';
  projectDescription = '';
  selectedProject: AiModelLabProject | null = null;
  classes: AiModelLabClass[] = [];
  images: AiModelLabImage[] = [];
  className = '';
  selectedUploadClassId: number | null = null;
  selectedFiles: File[] = [];
  imageUrl = '';
  isImportingUrl = false;
  urlImportStatus = '';
  testFile: File | null = null;
  testImageUrl = '';
  testPreviewUrl = '';
  prediction: AiModelLabPrediction | null = null;
  trainingRun: AiModelLabTrainingRun | null = null;
  isLoading = true;
  isSaving = false;
  isClassSaving = false;
  isLoadingClasses = false;
  isUploading = false;
  isTraining = false;
  isTesting = false;
  errorMessage = '';
  successMessage = '';
  private trainingSubscription?: Subscription;

  constructor(private aiModelLab: AiModelLabService) {}

  ngOnInit(): void {
    this.loadWorkspace();
  }

  ngOnDestroy(): void {
    this.trainingSubscription?.unsubscribe();
    this.revokeImageUrls();
    this.clearTestPreview();
  }

  loadWorkspace(): void {
    this.isLoading = true;
    this.errorMessage = '';
    this.aiModelLab.getWorkspace().subscribe({
      next: (workspace) => {
        this.workspace = workspace;
        this.projects = workspace.projects || [];
        this.isLoading = false;
      },
      error: (error) => {
        this.errorMessage = error?.error?.error || 'We could not load your AI Model Lab. Please sign in again and retry.';
        this.isLoading = false;
      }
    });
  }

  createProject(): void {
    const name = this.projectName.trim();
    if (!name || this.isSaving) return;
    this.isSaving = true;
    this.errorMessage = '';
    this.successMessage = '';
    this.aiModelLab.createProject({ name, description: this.projectDescription.trim() }).subscribe({
      next: (response) => {
        this.projects = [response.project, ...this.projects];
        this.projectName = '';
        this.projectDescription = '';
        this.successMessage = 'Your project workspace is ready.';
        this.isSaving = false;
      },
      error: (error) => {
        this.errorMessage = error?.error?.error || 'Project creation failed. Please try again.';
        this.isSaving = false;
      }
    });
  }

  selectProject(project: AiModelLabProject): void {
    this.trainingSubscription?.unsubscribe();
    this.isTraining = false;
    this.selectedProject = project;
    this.classes = [];
    this.images = [];
    this.className = '';
    this.trainingRun = null;
    this.prediction = null;
    this.isLoadingClasses = true;
    this.aiModelLab.getClasses(project.id).subscribe({
      next: (response) => {
        if (this.selectedProject?.id !== project.id) return;
        this.classes = response.items || [];
        this.loadImages();
        this.loadLatestTrainingRun(project.id);
        this.isLoadingClasses = false;
      },
      error: (error) => {
        if (this.selectedProject?.id !== project.id) return;
        this.errorMessage = error?.error?.error || 'Could not load project classes.';
        this.isLoadingClasses = false;
      }
    });
  }

  addClass(): void {
    const name = this.className.trim();
    if (!this.selectedProject || !name || this.isClassSaving) return;
    this.isClassSaving = true;
    this.errorMessage = '';
    this.aiModelLab.createClass(this.selectedProject.id, name).subscribe({
      next: (response) => {
        this.classes = [...this.classes, response.class];
        this.className = '';
        this.isClassSaving = false;
      },
      error: (error) => {
        this.errorMessage = error?.error?.error || 'Could not create this class.';
        this.isClassSaving = false;
      }
    });
  }

  deleteClass(item: AiModelLabClass): void {
    this.aiModelLab.deleteClass(item.id).subscribe({
      next: response => {
        this.classes = this.classes.filter(value => value.id !== item.id);
        this.loadImages();
        this.successMessage = response.storage_cleanup === 'pending'
          ? 'Class deleted. Private file cleanup is queued and will retry automatically.'
          : 'Class and its stored images deleted.';
      },
      error: (error) => this.errorMessage = error?.error?.error || 'Could not delete this class.'
    });
  }

  deleteProject(project: AiModelLabProject): void {
    if (!window.confirm(`Permanently delete "${project.name}" and its images, datasets and trained models? This cannot be undone.`)) return;
    this.aiModelLab.deleteProject(project.id).subscribe({
      next: response => {
        this.projects = this.projects.filter(item => item.id !== project.id);
        if (this.selectedProject?.id === project.id) {
          this.trainingSubscription?.unsubscribe();
          this.isTraining = false;
          this.trainingRun = null;
          this.selectedProject = null;
          this.classes = [];
          this.revokeImageUrls();
          this.images = [];
        }
        this.successMessage = response.storage_cleanup === 'pending'
          ? 'Project deleted. Private file cleanup is queued and will retry automatically.'
          : 'Project and its stored data deleted.';
      },
      error: (error) => this.errorMessage = error?.error?.error || 'Could not delete this project.'
    });
  }

  openUploader(classId: number): void {
    this.selectedUploadClassId = classId;
    this.selectedFiles = [];
    this.imageUrl = '';
  }

  onFilesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.selectedFiles = Array.from(input.files || []).filter(file =>
      ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) && file.size <= 8 * 1024 * 1024
    );
    if (input.files?.length && this.selectedFiles.length !== input.files.length) {
      this.errorMessage = 'Only JPG, PNG or WEBP images up to 8 MB each are accepted.';
    }
  }

  uploadImages(): void {
    if (!this.selectedProject || !this.selectedUploadClassId || !this.selectedFiles.length || this.isUploading) return;
    this.isUploading = true;
    this.errorMessage = '';
    const files = [...this.selectedFiles];
    from(files).pipe(
      concatMap(file => this.aiModelLab.uploadImage(this.selectedProject!.id, this.selectedUploadClassId!, file)),
      finalize(() => {
        this.isUploading = false;
        this.selectedFiles = [];
        this.selectedUploadClassId = null;
      })
    ).subscribe({
      next: () => this.successMessage = 'Image uploaded and automatically resized.',
      error: (error) => this.errorMessage = error?.error?.error || 'One of the images could not be uploaded.'
    }).add(() => this.loadImages());
  }

  importImageUrl(): void {
    const url = this.imageUrl.trim();
    if (!this.selectedProject || !this.selectedUploadClassId || !url || this.isImportingUrl) return;
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url);
    } catch {
      this.errorMessage = 'Enter a complete webpage or image URL, including https://.';
      return;
    }
    if (parsedUrl.protocol !== 'https:' || parsedUrl.username || parsedUrl.password) {
      this.errorMessage = 'For safety, use a public HTTPS webpage or image URL.';
      return;
    }
    this.isImportingUrl = true;
    this.urlImportStatus = 'Checking the URL and looking for an image…';
    this.errorMessage = '';
    this.successMessage = '';
    this.aiModelLab.importImageUrl(this.selectedProject.id, this.selectedUploadClassId, url).subscribe({
      next: response => {
        this.imageUrl = '';
        this.urlImportStatus = '';
        this.successMessage = response?.message || 'Image imported, resized and saved to your dataset.';
        this.isImportingUrl = false;
        this.loadImages();
      },
      error: error => {
        this.urlImportStatus = '';
        this.errorMessage = error?.error?.error || 'Could not import an image from this URL. Check that the page is public and contains a supported image.';
        this.isImportingUrl = false;
      }
    });
  }

  loadImages(): void {
    if (!this.selectedProject) return;
    this.revokeImageUrls();
    this.aiModelLab.getImages(this.selectedProject.id).subscribe({
      next: (response) => {
        this.images = response.items || [];
        this.images.forEach(image => {
          this.aiModelLab.getImageThumbnail(image.id).subscribe({
            next: blob => image.previewUrl = URL.createObjectURL(blob),
            error: () => image.previewUrl = ''
          });
        });
      },
      error: (error) => this.errorMessage = error?.error?.error || 'Could not load dataset images.'
    });
  }

  deleteImage(image: AiModelLabImage): void {
    this.aiModelLab.deleteImage(image.id).subscribe({
      next: response => {
        if (image.previewUrl) URL.revokeObjectURL(image.previewUrl);
        this.images = this.images.filter(item => item.id !== image.id);
        this.successMessage = response.storage_cleanup === 'pending'
          ? 'Image removed. Private file cleanup is queued and will retry automatically.'
          : 'Image removed from your dataset.';
      },
      error: (error) => this.errorMessage = error?.error?.error || 'Could not remove this image.'
    });
  }

  getClassName(classId: number | null): string {
    return this.classes.find(item => item.id === classId)?.name || 'selected class';
  }

  getImageCount(classId: number): number {
    return this.images.filter(image => image.class_id === classId).length;
  }

  getDatasetReady(): boolean {
    return this.classes.length >= 2 && this.classes.every(item => this.getImageCount(item.id) >= 5);
  }

  startTraining(): void {
    if (!this.selectedProject || this.isTraining || !this.getDatasetReady()) return;
    this.errorMessage = '';
    this.aiModelLab.trainProject(this.selectedProject.id).subscribe({
      next: response => {
        this.isTraining = true;
        this.pollTrainingRun(response.run_id, this.selectedProject!.id);
      },
      error: error => {
        // Another tab may have queued training first. Resume that run rather
        // than leaving the user with a misleading "already running" error.
        if (error?.status === 409 && error?.error?.run_id) {
          this.isTraining = true;
          this.pollTrainingRun(Number(error.error.run_id), this.selectedProject!.id);
          return;
        }
        this.errorMessage = error?.error?.error || 'Could not start training.';
      }
    });
  }

  private loadLatestTrainingRun(projectId: number): void {
    this.aiModelLab.getLatestTrainingRun(projectId).subscribe({
      next: response => {
        if (this.selectedProject?.id !== projectId || !response.run) return;
        this.trainingRun = response.run;
        if (response.run.status === 'queued' || response.run.status === 'running') {
          this.isTraining = true;
          this.pollTrainingRun(response.run.id, projectId);
        } else if (response.run.status === 'completed') {
          this.selectedProject.status = 'trained';
        } else if (response.run.status === 'failed') {
          this.errorMessage = response.run.error || 'The latest training attempt failed.';
        }
      },
      error: error => {
        if (this.selectedProject?.id === projectId) {
          this.errorMessage = error?.error?.error || 'Could not restore the latest training status.';
        }
      }
    });
  }

  private pollTrainingRun(runId: number, projectId: number): void {
    this.trainingSubscription?.unsubscribe();
    this.trainingSubscription = timer(0, 1500).pipe(
      switchMap(() => this.aiModelLab.getTrainingRun(runId)),
      takeWhile(run => run.status === 'queued' || run.status === 'running', true)
    ).subscribe({
      next: run => {
        if (this.selectedProject?.id !== projectId) return;
        this.trainingRun = run;
        this.isTraining = run.status === 'queued' || run.status === 'running';
        if (run.status === 'completed') {
          this.successMessage = 'Your image classifier is trained and ready to test.';
          this.selectedProject.status = 'trained';
        } else if (run.status === 'failed') {
          this.errorMessage = run.error || 'Training failed. Review your dataset and try again.';
        }
      },
      error: error => {
        if (this.selectedProject?.id !== projectId) return;
        this.isTraining = false;
        this.errorMessage = error?.error?.error || 'Could not retrieve training progress.';
      }
    });
  }

  onTestFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] || null;
    this.testFile = null;
    this.testImageUrl = '';
    this.prediction = null;
    this.clearTestPreview();
    this.errorMessage = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      this.errorMessage = 'Unsupported file format. Choose a JPG, PNG or WEBP image.';
      input.value = '';
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      this.errorMessage = 'This image is larger than 8 MB. Choose a smaller image.';
      input.value = '';
      return;
    }
    this.testFile = file;
    this.testPreviewUrl = URL.createObjectURL(file);
  }

  onTestImageUrlChanged(value: string): void {
    this.testImageUrl = value;
    if (value.trim()) {
      this.testFile = null;
      this.clearTestPreview();
    }
    this.prediction = null;
    this.errorMessage = '';
  }

  private clearTestPreview(): void {
    if (this.testPreviewUrl.startsWith('blob:')) URL.revokeObjectURL(this.testPreviewUrl);
    this.testPreviewUrl = '';
  }

  testModel(): void {
    if (!this.selectedProject || this.isTesting) return;
    const url = this.testImageUrl.trim();
    if (!this.testFile && !url) {
      this.errorMessage = 'Upload an image or paste a webpage/direct image URL to test.';
      return;
    }

    let request: Observable<AiModelLabPrediction>;
    if (url) {
      let parsedUrl: URL;
      try {
        parsedUrl = new URL(url);
      } catch {
        this.errorMessage = 'Enter a complete webpage or image URL, including https://.';
        return;
      }
      if (parsedUrl.protocol !== 'https:' || parsedUrl.username || parsedUrl.password) {
        this.errorMessage = 'For safety, use a public HTTPS webpage or image URL.';
        return;
      }
      request = this.aiModelLab.predictImageUrl(this.selectedProject.id, url);
    } else {
      request = this.aiModelLab.predictImage(this.selectedProject.id, this.testFile!);
    }

    this.isTesting = true;
    this.prediction = null;
    this.errorMessage = '';
    request.subscribe({
      next: result => {
        this.prediction = result;
        if (result.preview_data_url) this.testPreviewUrl = result.preview_data_url;
        this.isTesting = false;
      },
      error: error => {
        this.errorMessage = error?.error?.error || 'Could not classify this image.';
        this.isTesting = false;
      }
    });
  }

  private revokeImageUrls(): void {
    this.images.forEach(image => {
      if (image.previewUrl) URL.revokeObjectURL(image.previewUrl);
    });
  }
}

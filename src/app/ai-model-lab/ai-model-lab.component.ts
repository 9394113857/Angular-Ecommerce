import { Component, OnInit } from '@angular/core';
import {
  AiModelLabClass,
  AiModelLabProject,
  AiModelLabService,
  AiModelLabWorkspace
} from './ai-model-lab.service';

@Component({
  selector: 'app-ai-model-lab',
  templateUrl: './ai-model-lab.component.html',
  styleUrls: ['./ai-model-lab.component.css']
})
export class AiModelLabComponent implements OnInit {
  workspace: AiModelLabWorkspace | null = null;
  projects: AiModelLabProject[] = [];
  projectName = '';
  projectDescription = '';
  selectedProject: AiModelLabProject | null = null;
  classes: AiModelLabClass[] = [];
  className = '';
  isLoading = true;
  isSaving = false;
  isClassSaving = false;
  isLoadingClasses = false;
  errorMessage = '';
  successMessage = '';

  constructor(private aiModelLab: AiModelLabService) {}

  ngOnInit(): void {
    this.loadWorkspace();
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
        this.errorMessage = error?.error?.error ||
          'We could not load your AI Model Lab. Please sign in again and retry.';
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
    this.aiModelLab.createProject({
      name,
      description: this.projectDescription.trim()
    }).subscribe({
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
    this.selectedProject = project;
    this.classes = [];
    this.className = '';
    this.isLoadingClasses = true;
    this.aiModelLab.getClasses(project.id).subscribe({
      next: (response) => {
        this.classes = response.items || [];
        this.isLoadingClasses = false;
      },
      error: (error) => {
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
      next: () => this.classes = this.classes.filter(value => value.id !== item.id),
      error: (error) => this.errorMessage = error?.error?.error || 'Could not delete this class.'
    });
  }

  deleteProject(project: AiModelLabProject): void {
    if (!window.confirm(`Delete "${project.name}" and its temporary workspace?`)) return;

    this.aiModelLab.deleteProject(project.id).subscribe({
      next: () => {
        this.projects = this.projects.filter(item => item.id !== project.id);
        if (this.selectedProject?.id === project.id) {
          this.selectedProject = null;
          this.classes = [];
        }
        this.successMessage = 'Temporary project deleted.';
      },
      error: (error) => {
        this.errorMessage = error?.error?.error || 'Could not delete this project.';
      }
    });
  }
}

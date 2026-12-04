import { Component, OnInit } from '@angular/core';
import {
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
  isLoading = true;
  isSaving = false;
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

  deleteProject(project: AiModelLabProject): void {
    if (!window.confirm(`Delete "${project.name}" and its temporary workspace?`)) return;

    this.aiModelLab.deleteProject(project.id).subscribe({
      next: () => {
        this.projects = this.projects.filter(item => item.id !== project.id);
        this.successMessage = 'Temporary project deleted.';
      },
      error: (error) => {
        this.errorMessage = error?.error?.error || 'Could not delete this project.';
      }
    });
  }
}

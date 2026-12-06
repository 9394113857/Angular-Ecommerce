import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface AiModelLabProject {
  id: number;
  name: string;
  description: string;
  task_type: string;
  status: string;
  created_at: string | null;
  updated_at: string | null;
}

export interface AiModelLabClass {
  id: number;
  name: string;
  created_at: string | null;
}

export interface AiModelLabImage {
  id: number;
  class_id: number;
  class_name: string;
  filename: string;
  width: number;
  height: number;
  file_size: number;
  thumbnail_url: string;
  source_url?: string | null;
  created_at: string;
  previewUrl?: string;
}

export interface AiModelLabTrainingRun {
  id: number;
  project_id: number;
  status: 'queued' | 'running' | 'completed' | 'failed';
  progress: number;
  message: string;
  accuracy: number | null;
  loss: number | null;
  class_names: string[];
  metrics: any;
  error: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface AiModelLabPrediction {
  predicted_class: string;
  confidence: number;
  predictions: Array<{ class_name: string; confidence: number }>;
  preview_data_url?: string;
  source?: 'upload' | 'url';
  filename?: string;
  dataset_saved?: boolean;
}

export interface AiModelLabWorkspace {
  session: { id: number; status: string; expires_at: string };
  projects: AiModelLabProject[];
  retention: 'permanent';
}

@Injectable({ providedIn: 'root' })
export class AiModelLabService {
  private readonly baseUrl = 'https://assistant-service-g24j.onrender.com/api/v1/ml-lab';

  constructor(private http: HttpClient) {}

  getWorkspace(): Observable<AiModelLabWorkspace> {
    return this.http.get<AiModelLabWorkspace>(`${this.baseUrl}/session/current`);
  }

  createProject(payload: { name: string; description: string }): Observable<{ message: string; project: AiModelLabProject }> {
    return this.http.post<{ message: string; project: AiModelLabProject }>(`${this.baseUrl}/projects`, payload);
  }

  getClasses(projectId: number): Observable<{ items: AiModelLabClass[] }> {
    return this.http.get<{ items: AiModelLabClass[] }>(`${this.baseUrl}/projects/${projectId}/classes`);
  }

  createClass(projectId: number, name: string): Observable<{ class: AiModelLabClass }> {
    return this.http.post<{ class: AiModelLabClass }>(`${this.baseUrl}/projects/${projectId}/classes`, { name });
  }

  deleteClass(classId: number): Observable<{ message: string; storage_cleanup?: 'completed' | 'pending' }> {
    return this.http.delete<{ message: string; storage_cleanup?: 'completed' | 'pending' }>(`${this.baseUrl}/classes/${classId}`);
  }

  deleteProject(projectId: number): Observable<{ message: string; storage_cleanup?: 'completed' | 'pending' }> {
    return this.http.delete<{ message: string; storage_cleanup?: 'completed' | 'pending' }>(`${this.baseUrl}/projects/${projectId}`);
  }

  uploadImage(projectId: number, classId: number, file: File): Observable<any> {
    const body = new FormData();
    body.append('image', file, file.name);
    return this.http.post(
      `${this.baseUrl}/projects/${projectId}/classes/${classId}/images`,
      body
    );
  }

  importImageUrl(projectId: number, classId: number, url: string): Observable<any> {
    return this.http.post(
      `${this.baseUrl}/projects/${projectId}/classes/${classId}/image-urls`,
      { url }
    );
  }

  getImages(projectId: number): Observable<{ items: AiModelLabImage[] }> {
    return this.http.get<{ items: AiModelLabImage[] }>(`${this.baseUrl}/projects/${projectId}/images`);
  }

  getImageThumbnail(imageId: number): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/images/${imageId}/thumbnail`, { responseType: 'blob' });
  }

  deleteImage(imageId: number): Observable<{ message: string; storage_cleanup?: 'completed' | 'pending' }> {
    return this.http.delete<{ message: string; storage_cleanup?: 'completed' | 'pending' }>(`${this.baseUrl}/images/${imageId}`);
  }

  trainProject(projectId: number): Observable<{ message: string; run_id: number; status: string }> {
    return this.http.post<{ message: string; run_id: number; status: string }>(`${this.baseUrl}/projects/${projectId}/train`, {});
  }

  getLatestTrainingRun(projectId: number): Observable<{ run: AiModelLabTrainingRun | null }> {
    return this.http.get<{ run: AiModelLabTrainingRun | null }>(
      `${this.baseUrl}/projects/${projectId}/training-runs/latest`
    );
  }

  getTrainingRun(runId: number): Observable<AiModelLabTrainingRun> {
    return this.http.get<AiModelLabTrainingRun>(`${this.baseUrl}/training-runs/${runId}`);
  }

  predictImage(projectId: number, file: File): Observable<AiModelLabPrediction> {
    const body = new FormData();
    body.append('image', file, file.name);
    return this.http.post<AiModelLabPrediction>(`${this.baseUrl}/projects/${projectId}/predict`, body);
  }

  predictImageUrl(projectId: number, url: string): Observable<AiModelLabPrediction> {
    return this.http.post<AiModelLabPrediction>(
      `${this.baseUrl}/projects/${projectId}/predict-url`,
      { url }
    );
  }
}

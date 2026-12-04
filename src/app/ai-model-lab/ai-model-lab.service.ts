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

export interface AiModelLabWorkspace {
  session: {
    id: number;
    status: string;
    expires_at: string;
  };
  projects: AiModelLabProject[];
  retention: 'temporary';
}

@Injectable({ providedIn: 'root' })
export class AiModelLabService {
  private readonly baseUrl =
    'https://assistant-service-g24j.onrender.com/api/v1/ml-lab';

  constructor(private http: HttpClient) {}

  getWorkspace(): Observable<AiModelLabWorkspace> {
    return this.http.get<AiModelLabWorkspace>(`${this.baseUrl}/session/current`);
  }

  createProject(payload: { name: string; description: string }): Observable<{
    message: string;
    project: AiModelLabProject;
  }> {
    return this.http.post<{
      message: string;
      project: AiModelLabProject;
    }>(`${this.baseUrl}/projects`, payload);
  }

  deleteProject(projectId: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(
      `${this.baseUrl}/projects/${projectId}`
    );
  }
}

import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
export type ReviewQueueStatus = 'pending' | 'reviewed' | 'all';
export interface ReviewIntentRecord { id:number; user_message:string; predicted_intent:string; confidence_score:number|null; actual_intent:string|null; model_version:string|null; created_at:string|null; reviewer_user_id:number|null; reviewed_at:string|null; }
export interface ReviewQueueResponse { items:ReviewIntentRecord[]; total:number; limit:number; offset:number; status:ReviewQueueStatus; }
export interface ReviewIntentCatalogue { intents:string[]; total:number; }
export interface TrainingReadinessClass {
  intent:string; reviewed_unique_examples:number; reviewed_records:number;
  pending_review_records:number; minimum_required:number; additional_examples_needed:number;
  status:'eligible'|'needs_examples'|'not_started';
}
export interface TrainingReadinessResponse {
  classes:TrainingReadinessClass[]; registered_intent_classes:number; reviewed_intent_classes:number;
  eligible_intent_classes:number; minimum_examples_per_intent:number; minimum_eligible_classes:number;
  minimum_class_requirements_met:boolean; total_reviewed_unique_examples:number;
  total_pending_review_records:number; conflicting_message_groups_excluded:number;
}
@Injectable({providedIn:'root'})
export class AdminIntentReviewService {
  private readonly baseUrl='https://assistant-service-g24j.onrender.com/api/v1/assistant';
  constructor(private http:HttpClient) {}
  getSupportedIntents():Observable<ReviewIntentCatalogue> { return this.http.get<ReviewIntentCatalogue>(`${this.baseUrl}/training/review-intents`); }
  getTrainingReadiness():Observable<TrainingReadinessResponse> { return this.http.get<TrainingReadinessResponse>(`${this.baseUrl}/training/readiness`); }
  getReviewQueue(status:ReviewQueueStatus,limit:number,offset:number,intent?:string):Observable<ReviewQueueResponse> {
    let params=new HttpParams().set('status',status).set('limit',limit).set('offset',offset);
    if(intent) params=params.set('intent',intent);
    return this.http.get<ReviewQueueResponse>(`${this.baseUrl}/training/review-queue`,{params});
  }
  submitReview(recordId:number,actualIntent:string):Observable<unknown> { return this.http.post(`${this.baseUrl}/training/${recordId}/review`,{actual_intent:actualIntent}); }
}

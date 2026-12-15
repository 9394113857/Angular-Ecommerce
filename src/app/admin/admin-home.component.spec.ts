import {ComponentFixture,TestBed} from '@angular/core/testing';
import {FormsModule} from '@angular/forms';
import {of,throwError} from 'rxjs';
import {AdminHomeComponent} from './admin-home.component';
import {AdminIntentReviewService} from '../services/admin-intent-review.service';
import {SystemReadinessService} from '../services/system-readiness.service';
describe('AdminHomeComponent',()=>{
 let fixture:ComponentFixture<AdminHomeComponent>;let component:AdminHomeComponent;let api:jasmine.SpyObj<AdminIntentReviewService>;
 beforeEach(async()=>{
  api=jasmine.createSpyObj('AdminIntentReviewService',['getSupportedIntents','getTrainingReadiness','getReviewQueue','submitReview']);
  api.getSupportedIntents.and.returnValue(of({intents:['greeting','show_orders'],total:2}));
  api.getTrainingReadiness.and.returnValue(of({classes:[{intent:'greeting',reviewed_unique_examples:2,reviewed_records:2,pending_review_records:1,minimum_required:10,additional_examples_needed:8,status:'needs_examples'}],registered_intent_classes:2,reviewed_intent_classes:1,eligible_intent_classes:0,minimum_examples_per_intent:10,minimum_eligible_classes:2,minimum_class_requirements_met:false,total_reviewed_unique_examples:2,total_pending_review_records:1,conflicting_message_groups_excluded:0}));
  api.getReviewQueue.and.returnValue(of({items:[{id:7,user_message:'Show my orders',predicted_intent:'show_orders',confidence_score:.82,actual_intent:null,model_version:'test-model',created_at:null,reviewer_user_id:null,reviewed_at:null}],total:1,limit:20,offset:0,status:'pending'}));
  api.submitReview.and.returnValue(of({}));
  const systemReadiness=jasmine.createSpyObj('SystemReadinessService',['retryNow'],{state$:of({ready:true,checking:false,dependencies:[{id:'feedback',name:'Feedback Service',url:'/feedback-api/health',healthUrl:'https://backend-feedback-service-gnfv.onrender.com/health',state:'up',required:false}],lastCheckedAt:new Date()})});
  await TestBed.configureTestingModule({declarations:[AdminHomeComponent],imports:[FormsModule],providers:[{provide:AdminIntentReviewService,useValue:api},{provide:SystemReadinessService,useValue:systemReadiness}]}).compileComponents();
  fixture=TestBed.createComponent(AdminHomeComponent);component=fixture.componentInstance;
 });
 it('loads shared backend health including the new feedback endpoint for admins',()=>{fixture.detectChanges();expect(component.serviceDependencies[0].healthUrl).toBe('https://backend-feedback-service-gnfv.onrender.com/health');});
 it('loads the catalogue and pending queue',()=>{fixture.detectChanges();expect(api.getSupportedIntents).toHaveBeenCalled();expect(api.getTrainingReadiness).toHaveBeenCalled();expect(api.getReviewQueue).toHaveBeenCalledWith('pending',20,0,undefined);expect(component.selectedIntents[7]).toBe('show_orders');expect(component.readiness?.classes[0].additional_examples_needed).toBe(8);});
 it('submits a human review and reloads the queue',()=>{fixture.detectChanges();component.submitReview(component.records[0]);expect(api.submitReview).toHaveBeenCalledWith(7,'show_orders');expect(api.getReviewQueue).toHaveBeenCalledTimes(2);});
 it('rejects a value outside the trusted catalogue in the UI',()=>{fixture.detectChanges();component.selectedIntents[7]='untrusted_intent';component.submitReview(component.records[0]);expect(api.submitReview).not.toHaveBeenCalled();});
 it('reports a catalogue service failure',()=>{api.getSupportedIntents.and.returnValue(throwError(()=>({status:503})));fixture.detectChanges();expect(component.errorMessage).toContain('trusted intent catalogue');expect(api.getReviewQueue).not.toHaveBeenCalled();});
});

import argparse,json,time
from pathlib import Path
import numpy as np
import joblib
import sklearn
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.pipeline import Pipeline, FeatureUnion
from sklearn.preprocessing import FunctionTransformer,StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.multiclass import OneVsRestClassifier
from sklearn.metrics import f1_score,precision_score,recall_score,classification_report,accuracy_score,hamming_loss
from afpm.dataset import LABELS,build,write_csv
from afpm.features import structural_features
DEFAULT=Path(__file__).resolve().parent/'artifacts'

def summarize(y,p):
    return {'macro_f1':float(f1_score(y,p,average='macro',zero_division=0)),'micro_f1':float(f1_score(y,p,average='micro',zero_division=0)),'macro_precision':float(precision_score(y,p,average='macro',zero_division=0)),'macro_recall':float(recall_score(y,p,average='macro',zero_division=0)),'exact_match_accuracy':float(accuracy_score(y,p)),'hamming_loss':float(hamming_loss(y,p)),'per_label':classification_report(y,p,target_names=list(LABELS),output_dict=True,zero_division=0)}

def main():
    parser=argparse.ArgumentParser(); parser.add_argument('--rows-per-family',type=int,default=500); parser.add_argument('--output',type=Path,default=DEFAULT); parser.add_argument('--skip-xgboost',action='store_true'); args=parser.parse_args()
    if not 50<=args.rows_per_family<=2000: parser.error('rows-per-family must be 50..2000')
    out=args.output; out.mkdir(parents=True,exist_ok=True); rows=build(args.rows_per_family); write_csv(rows,out/'synthetic_prompts.csv')
    sets={s:[r for r in rows if r['split']==s] for s in ['train','validation','test']}; X={s:[r['prompt'] for r in rs] for s,rs in sets.items()}; y={s:np.array([[r[l] for l in LABELS] for r in rs],dtype=int) for s,rs in sets.items()}
    print('AFPM / SYNTHETIC STRUCTURAL RISK CLASSIFICATION',flush=True)
    for s in sets: print(s.upper(),len(sets[s]),'examples;',len(set(r['family'] for r in sets[s])),'template families',flush=True)
    features=FeatureUnion([('words',TfidfVectorizer(ngram_range=(1,2),min_df=2,max_features=7000,sublinear_tf=True)),('chars',TfidfVectorizer(analyzer='char_wb',ngram_range=(3,5),min_df=3,max_features=10000,sublinear_tf=True)),('structure',Pipeline([('extract',FunctionTransformer(structural_features,validate=False)),('scale',StandardScaler())]))])
    Xtr=features.fit_transform(X['train']); Xval=features.transform(X['validation'])
    candidates={'logistic_regression':OneVsRestClassifier(LogisticRegression(max_iter=700,class_weight='balanced',random_state=42))}
    if not args.skip_xgboost:
        try:
            from xgboost import XGBClassifier
            candidates['xgboost']=OneVsRestClassifier(XGBClassifier(n_estimators=60,max_depth=3,learning_rate=.15,subsample=.85,colsample_bytree=.6,tree_method='hist',n_jobs=2,random_state=42,eval_metric='logloss'))
        except ImportError: print('XGBoost unavailable; using logistic regression only.',flush=True)
    fitted={}; comparison={}
    for name,model in candidates.items():
        print('TRAINING:',name,flush=True); start=time.perf_counter(); model.fit(Xtr,y['train']); prob=np.asarray(model.predict_proba(Xval))
        grid=np.arange(.2,.81,.05); thresholds=np.array([max(grid,key=lambda t:(f1_score(y['validation'][:,j],prob[:,j]>=t,zero_division=0),-abs(t-.5))) for j in range(len(LABELS))]); m=summarize(y['validation'],prob>=thresholds)
        comparison[name]={'validation':m,'train_seconds':round(time.perf_counter()-start,2),'thresholds':thresholds.tolist()}; fitted[name]=(model,thresholds); print('VALIDATION MACRO F1:',round(m['macro_f1'],4),flush=True)
    winner=max(comparison,key=lambda n:comparison[n]['validation']['macro_f1']); model,thresholds=fitted[winner]; prob=np.asarray(model.predict_proba(features.transform(X['test']))); pred=(prob>=thresholds).astype(int); test=summarize(y['test'],pred)
    bundle={'schema_version':1,'features':features,'model':model,'model_name':winner,'labels':list(LABELS),'thresholds':thresholds,'training_source':'synthetic_construction','sklearn_version':sklearn.__version__}; joblib.dump(bundle,out/'afpm.joblib',compress=3)
    report={'dataset_source':'synthetic construction labels, not human-verified or empirical LLM outcomes','model_selected':winner,'split_sizes':{s:len(rs) for s,rs in sets.items()},'split_families':{s:sorted(set(r['family'] for r in rs)) for s,rs in sets.items()},'model_comparison':comparison,'heldout_synthetic_test':test,'limitations':['Disjoint template families still share synthetic label definitions.','Scores are not calibrated probabilities of LLM failure.','Human-labelled and outcome-linked evaluation is required before real-world accuracy claims.']}
    (out/'metrics.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
    errors=[{'prompt':r['prompt'],'family':r['family'],'expected':[l for j,l in enumerate(LABELS) if y['test'][i,j]],'predicted':[l for j,l in enumerate(LABELS) if pred[i,j]],'scores':{l:round(float(prob[i,j]),4) for j,l in enumerate(LABELS)}} for i,r in enumerate(sets['test']) if not np.array_equal(y['test'][i],pred[i])]; (out/'test_errors.json').write_text(json.dumps(errors,indent=2),encoding='utf-8')
    print('SELECTED MODEL:',winner,flush=True); print('HELD-OUT SYNTHETIC MACRO F1:',round(test['macro_f1'],4),flush=True); print('HELD-OUT SYNTHETIC MICRO F1:',round(test['micro_f1'],4),flush=True)
    for l in LABELS: print(l,round(test['per_label'][l]['f1-score'],4),flush=True)
    print('MODEL SAVED:',out/'afpm.joblib',flush=True); print('AFPM TRAINING COMPLETE (SYNTHETIC BENCHMARK ONLY)',flush=True)
if __name__=='__main__': main()


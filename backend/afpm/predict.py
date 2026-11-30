import argparse,json
from pathlib import Path
import joblib
import numpy as np
DEFAULT=Path(__file__).resolve().parent/'artifacts'/'afpm.joblib'
def load_model(path=DEFAULT):
    # Only load locally trained or explicitly trusted joblib artifacts.
    return joblib.load(path)
def predict(prompt,bundle):
    if not prompt.strip(): raise ValueError('Prompt cannot be empty.')
    probs=np.asarray(bundle['model'].predict_proba(bundle['features'].transform([prompt])))[0]
    risks=[{'label':l,'score':round(float(p),4),'threshold':round(float(t),4),'flagged':bool(p>=t)} for l,p,t in zip(bundle['labels'],probs,bundle['thresholds'])]; risks.sort(key=lambda x:x['score'],reverse=True)
    return {'model':bundle['model_name'],'training_source':bundle['training_source'],'risks':risks,'disclaimer':'Experimental structural risk flags, not calibrated probabilities of LLM failure. Verify flags using controlled experiments.'}
def main():
    p=argparse.ArgumentParser(); p.add_argument('prompt',nargs='?'); p.add_argument('--model',type=Path,default=DEFAULT); a=p.parse_args()
    if not a.model.exists(): p.error('Train first: python -m afpm.train')
    print(json.dumps(predict(a.prompt if a.prompt is not None else input('Enter prompt: '),load_model(a.model)),indent=2))
if __name__=='__main__': main()

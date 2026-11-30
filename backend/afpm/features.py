import re
from collections import Counter
import numpy as np
PATTERNS=[r'\b(must|only|never|exactly|exclusively|do not|cannot|no|without|require)\b',r'\b(and|also|include|provide|cover|add|every|all|each)\b',r'\b(perfect|best|modern|creative|exceptional|ideal|innovative|impressive|extraordinary|beautiful|brilliant|great|amazing|premium|delightful)\b',r'\b(attached|attachment|uploaded|earlier|previous|above|last time|other chat|yesterday|shared|referenced)\b',r'\b(format|structure|artifact|representation|arrangement|deliverable|form|somehow)\b',r'\b(table|json|csv|markdown|paragraph|bullet|list|checklist|poem|script)\b',r'\b(brief|short|compact|concise|small|under|within|at most)\b',r'\b(exhaustive|complete|full|every|entire|all)\b',r'\b(not|never|exclude|avoid|no|without)\b',r'\b(exactly|at least|at most|under|over|fewer than|more than)\b']
COMPILED=[re.compile(p,re.I) for p in PATTERNS]

def structural_features(texts):
    result=[]
    for text in texts:
        t=text.lower(); words=re.findall(r"\b[\w'-]+\b",t); n=len(words)
        sentences=[' '.join(s.split()).strip(' -') for s in re.split(r'[.!?;\n]+',t) if s.strip(' -')]
        c=Counter(sentences); bigrams=Counter(zip(words,words[1:])); exact_nums=re.findall(r'\bexactly\s+(\d+)',t)
        row=[n,len(t),len(sentences),len(set(words))/max(n,1),sum(v-1 for v in c.values()),max(c.values(),default=0),sum(v-1 for v in bigrams.values())/max(n,1),t.count(','),t.count(';'),t.count('\n'),t.count(':'),len(re.findall(r'\b\d+\b',t)),len(set(exact_nums)),int(len(set(exact_nums))>1),int(bool(re.search(r'\b(never|do not|exclude|no)\b',t)) and bool(re.search(r'\b(must|include|use|mention)\b',t)))]
        for p in COMPILED:
            count=len(p.findall(t)); row += [count,count/max(n,1)]
        result.append(row)
    return np.asarray(result,dtype=float)

import csv
import random
from pathlib import Path

LABELS = ('conflicting_instructions','ambiguous_requirements','missing_context','unspecified_output_format','redundant_instructions','constraint_overload')
# Construction-labelled examples, NOT measured LLM failures.
# Each family has a distinct task and risky/benign clause pair per label.
FAMILIES = [
('editorial','Draft a short editorial about {topic}.',[
('Use exactly {n} words. Use exactly {m} words.','Use approximately {n} words.'),
('Make it extraordinary and perfect.','Open with a concrete example.'),
('Follow the attached style guide and its examples.','Use this style guide: plain language and short paragraphs.'),
('Return the deliverable in whatever format feels right.','Return a title and two paragraphs.'),
('Use active voice. Use active voice.','Use active voice.'),
('Include eight headings, five examples, three analogies, two quotes, a glossary, a timeline, a quiz and a bibliography in this short piece.','Include an example and a conclusion.')]),
('software','Describe a design for a small {topic} application.',[
('Use Python only; all code must be written exclusively in JavaScript.','Use Python for the backend and JavaScript for the browser.'),
('Make everything modern, elegant and impressive.','Use accessible contrast and responsive spacing.'),
('Implement the behavior specified in the document I uploaded earlier.','Implement this behavior: users can add and remove entries.'),
('Provide the result in a suitable but unspecified representation.','Return a JSON object with keys title and features.'),
('Include installation steps. Include installation steps.','Include installation steps.'),
('In one short answer include the UI, API, database, deployment, load tests, accessibility audit, threat model, monitoring and full source code.','Include the UI and API design.')]),
('lesson','Prepare a brief lesson on {topic}.',[
('Do not use any examples. Include three examples.','Include three short examples.'),
('Make it as good as possible for everyone.','Write for a beginner who knows arithmetic.'),
('Adapt it to the students described in the previous conversation.','Adapt it to students aged 12 who are new to the subject.'),
('Choose the best arrangement yourself; no deliverable structure is specified.','Use a definition, an example and a practice question.'),
('Define every new term. Define every new term.','Define every new term.'),
('Within the brief lesson cover every subtopic, full history, derivation, five exercises, solutions, quiz, diagrams, glossary and references.','Cover two core ideas and one exercise.')]),
('analysis','Summarize the main considerations for {topic}.',[
('Use bullet points exclusively. Do not use bullet points.','Use three bullet points.'),
('Find the most interesting insights without defining interesting.','Identify the two largest measurable differences.'),
('Use the figures in the spreadsheet referenced above.','Use these sample figures: A=12 and B=18.'),
('Output something useful; decide the type of artifact yourself.','Return a two-column Markdown table.'),
('State your assumptions. State your assumptions.','State your assumptions.'),
('In a brief summary add all historical trends, every segment, all risks, forecasts, equations, charts, sources, alternatives and implementation steps.','Include one assumption and two findings.')]),
('support','Compose a concise support reply about {topic}.',[
('Never mention the product name. Mention the product name in every sentence.','Mention the product name once.'),
('Make the customer completely delighted, whatever that takes.','Acknowledge the issue and provide a next step.'),
('Use the customer account details from the file I sent.','Assume the customer reports a delayed order and has no order ID.'),
('Use an appropriate response artifact, but its type is not given.','Return a greeting, resolution and closing.'),
('Be polite. Be polite.','Be polite.'),
('In a concise reply include an apology, diagnosis, escalation tree, policy, warranty, pricing, full FAQ, legal terms and troubleshooting script.','Include an apology and a practical next step.')]),
('planning','Create a compact plan for {topic}.',[
('Finish within {n} days. The duration must be exactly {m} days.','Use a {n}-day timeline.'),
('Make the plan ideal, innovative and world-class.','Prioritize tasks that two people can complete.'),
('Base it on the budget and schedule in the earlier attachment.','Assume a budget of 100 units and two available days.'),
('Present it somehow so the result looks right.','Return a numbered checklist.'),
('Include a deadline. Include a deadline.','Include a deadline.'),
('Keep the plan compact while supplying a full budget, Gantt chart, hiring plan, legal review, risk register, milestones, dependencies, KPI tree and procurement list.','Include milestones and a risk note.')]),
('creative','Write a small creative piece about {topic}.',[
('The entire piece must rhyme. No line may rhyme.','Use rhymes in the final two lines.'),
('Make it magical, iconic and unforgettable.','Use a recurring image of a window.'),
('Match the plot of the story I shared previously.','Use this plot: a traveller discovers a hidden garden.'),
('Use any creative output form without specifying one.','Return a four-line poem.'),
('Use a hopeful tone. Use a hopeful tone.','Use a hopeful tone.'),
('In a small piece include ten characters, five locations, complete backstory, three conflicts, a twist, a song, a moral, a sequel outline and glossary.','Include one character and a turning point.')]),
('research','Write a brief research note concerning {topic}.',[
('Include citations for every statement. Do not include any citations.','Cite any external factual claims.'),
('Make it rigorous and groundbreaking in unspecified ways.','Separate observations from hypotheses.'),
('Use the study results in the dataset supplied earlier.','Use these illustrative study values: 7, 8, and 9.'),
('Choose an output arrangement without any stated structure.','Return sections named Method, Observation and Limitation.'),
('Discuss limitations. Discuss limitations.','Discuss limitations.'),
('In one brief note include literature review, protocol, raw data, derivations, statistical tests, code, figures, preregistration, ethics and replication instructions.','Include a method and a limitation.')]),
('product','Propose a compact product concept for {topic}.',[
('The design must contain exactly {n} screens. It must contain exactly {m} screens.','The design should contain {n} screens.'),
('Make it premium and delightful without further criteria.','Use a clear primary action on every screen.'),
('Respect the design tokens and personas from the previous brief.','Assume the audience is new users on a small phone.'),
('Pick a deliverable form of your own; none is named.','Return a list of screens with one sentence per screen.'),
('Describe onboarding. Describe onboarding.','Describe onboarding.'),
('In a compact concept provide every screen, all states, user flows, design system, test plan, analytics, copy, pricing model and roadmap.','Describe onboarding and the main screen.')]),
('operations','Produce a short operations note for {topic}.',[
('The note must be written entirely in English. Write it entirely in Spanish.','Write the note in English.'),
('Optimize all outcomes to perfection with no success criteria.','Prioritize reducing waiting time.'),
('Use the incident record we discussed last time.','Assume the incident is a delayed shipment.'),
('Select whatever kind of document is suitable.','Return a table with columns action and owner.'),
('Assign an owner. Assign an owner.','Assign an owner.'),
('In a short note include a full audit, root cause tree, staffing plan, financial forecast, legal review, escalation playbook, inventory, training and SLA matrix.','Include two actions and their owners.')]),
('explanation_holdout','Give a concise explanation of {topic}.',[
('Begin with the conclusion; the conclusion must appear only at the very end.','Place a one-sentence conclusion at the end.'),
('Deliver something brilliant and next-level.','Use one everyday analogy to explain the central idea.'),
('Incorporate the figures from my other chat.','Use these figures as context: 4, 6, and 10.'),
('I need a deliverable, but you can decide whether it is a table, script, or prose.','Return a short paragraph followed by a checklist.'),
('Avoid acronyms. Avoid acronyms.','Avoid acronyms.'),
('The concise answer should simultaneously contain an exhaustive taxonomy, mathematical proof, complete tutorial, full comparison, worked examples, historical account, exercises, citations and glossary.','Include an explanation and one example.')]),
('communication_holdout','Prepare a small communication piece about {topic}.',[
('Exclude the word update from the entire text. The first word must be update.','Use the word update once.'),
('Make it wow-worthy with an exceptional vibe.','Use an inviting tone and concrete call to action.'),
('Use the unnamed details from the message I sent yesterday.','Assume the reader receives this information for the first time.'),
('Give me the artifact in whichever of several possible formats works.','Return a subject line and three-sentence message.'),
('Add a call to action. Add a call to action.','Add a call to action.'),
('For this small piece provide a detailed campaign strategy, ten variants, audience segmentation, budget, calendar, visual specs, press kit, test results and reporting template.','Include one message and a call to action.')])]
TOPICS = ['community events','online learning','water conservation','local transport','music discovery','personal budgeting','garden planning','team collaboration','energy efficiency','reading habits','food sharing','digital accessibility','public libraries','inventory management','career development','weather data','museum visits','customer feedback','language practice','recycling','bike maintenance','volunteer coordination','study schedules','photography','home organization','travel planning','software testing','urban design','note taking','healthy cooking','remote work','data visualization','document management','small business','sports analytics','community safety','book clubs','craft workshops','web design','science education']

def build(rows_per_family=500, seed=42):
    rng=random.Random(seed); rows=[]; seen=set()
    for i,(family,base,pairs) in enumerate(FAMILIES):
        split='train' if i<8 else 'validation' if i<10 else 'test'
        made=0; attempts=0
        while made<rows_per_family:
            attempts+=1
            if attempts>rows_per_family*100: raise RuntimeError('Too many duplicates')
            k=rng.choices(range(5),weights=[25,32,25,13,5],k=1)[0]
            active=set(rng.sample(range(len(LABELS)),k))
            n=rng.choice([2,3,4,5,6,8,10,12,15,20,50,80,100,150]); m=n+rng.choice([1,2,5,10,20])
            topic=rng.choice(TOPICS); pieces=[]
            for j,pair in enumerate(pairs):
                if j in active: pieces.append(pair[0].format(n=n,m=m))
                elif rng.random()<.5: pieces.append(pair[1].format(n=n,m=m))
            rng.shuffle(pieces)
            prompt=rng.choice([' ','\n','\n- ']).join([base.format(topic=topic)]+pieces)
            if prompt in seen: continue
            seen.add(prompt); made+=1
            rows.append({'prompt':prompt,'family':family,'split':split,'label_source':'synthetic_construction',**{l:int(j in active) for j,l in enumerate(LABELS)}})
    return rows

def write_csv(rows,path):
    path=Path(path); path.parent.mkdir(parents=True,exist_ok=True)
    with path.open('w',encoding='utf-8',newline='') as f:
        w=csv.DictWriter(f,fieldnames=['prompt','family','split','label_source',*LABELS]); w.writeheader(); w.writerows(rows)

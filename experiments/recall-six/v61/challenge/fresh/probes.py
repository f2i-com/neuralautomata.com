"""Novel two-turn conversations and evidence prompts for a small exploratory comparison."""
# First line | second line | response terms (exact tokens, lowercase)
CASES="""Heyo, you there?|I’m trying glassblowing on Saturday.|glassblowing glass kiln furnace
Morning pal!|My favourite way to unwind is crosswords.|crosswords crossword clue clues puzzles
hey :) how are things?|I rescued a cockatiel this week!|cockatiel bird birds parrot feather feathers
Well hello there|I'm learning to play the marimba.|marimba instrument music percussion
G'day, fancy a yarn?|I'm a bit obsessed with beekeeping lately.|beekeeping honey bees hives hive
hiya, how are ya?|I got into roller derby last month.|roller derby skating skates
hello you|My sister got me hooked on stargazing.|stargazing telescope planets stars astronomy sky
Hi there good to see you|I grow chillies on my balcony.|chillies chili chilli peppers garden plants
Hey hey|I could spend hours doing linocuts.|linocuts linocut printmaking prints
Hey mate, got a moment?|I make sourdough on the weekends.|sourdough bread starter baking loaf
I work at a call centre.|Outside work I love mountain biking.|biking bike bikes cycling trails
I just got home from the beach.|Can we switch to talking about astronomy?|astronomy telescope planets stars space
We're heading to the footy.|Changing topics, I'm learning calligraphy.|calligraphy handwriting letters lettering pen
Tell me about coffee.|Anyway, I’ve started sewing my own shirts.|sewing shirts shirt fabric patterns
My dog has a new leash.|Let’s talk about sketching now.|sketching draw drawing sketch sketches
I’m thinking of moving house.|Separate thought, I love board games.|board games game tabletop
The traffic was awful.|On a brighter note, my sunflowers are blooming.|sunflowers sunflower flowers garden plants
I've got a long train ride.|I’d rather chat about coding if that's okay.|coding code programming software
I'd like to chat about films.|Actually, how about birdwatching instead?|birdwatching birds bird binoculars
I did well on a quiz.|Enough about that, I’ve taken up kayaking.|kayaking kayak paddle paddling
I'm restoring a rusty bicycle.|Getting those brakes working was a real win.|brakes brake bicycle bike repair
I have a newborn kitten.|She just figured out how to climb my curtains.|kitten cat climb climbing curtains
I signed up for a choir.|Turns out I can sing the low parts.|choir song singing sing music
I’m doing a sudoku every night.|The tricky number puzzles take me ages.|sudoku numbers puzzles puzzle
Surfing is my thing.|Big waves are still a little scary though.|surfing surf waves wave
I'm a total cricket tragic.|Batting is my favourite part, hands down.|batting cricket bat
I’ve been hiking in the Grampians.|The trails are muddy but I love the views.|hiking hike trails trail views
I've started growing mushrooms.|Got my first crop from a bag of straw.|mushrooms mushroom growing grow crop
I’m training for a marathon.|The long runs are getting easier.|marathon running runs run race
I finally bought a camera.|Mostly taking photos of the moon so far.|camera photography photos photo moon""".splitlines()
TRIPLES=[
('home','Ida Saul Jin','Albany Toowoomba Mildura'),
('music','Ada Gavin Benji','xylophone sitar trumpet'),
('pet','Preet Cordelia Mick','ferret budgie tortoise'),
('job','Cedric Kira Willow','journalist electrician chef'),
('hobby','Chandra Gus Vera','woodworking archery puzzles'),
('home','Geoff Fia Nellie','Lismore Devonport Warrnambool'),
('music','Gabe Indi Maren','bassoon clarinet viola'),
('pet','Nadia Geoff Steffi','canary pony gecko'),
('job','Nathan Rosa Cyril','pilot surgeon farmer'),
('hobby','Yara Clem Deen','swimming ceramics knitting')]
STYLES={
 'home':('X lives in Y.','Where does X live?'),
 'music':('X plays the Y.','What instrument does X play?'),
 'pet':('X has a Y.','What pet does X have?'),
 'job':('X works as a Y.','What is X’s job?'),
 'hobby':('X enjoys Y.','What is X’s hobby?')}
def fixtures():
    chats=[]
    for i,line in enumerate(CASES):
        a,b,k=line.split('|')
        chats.append(dict(id='dialogue-'+str(i),group=['greeting','shift','continuation'][i//10],first=a,second=b,keywords=k.split()))
    facts=[]
    for i,(kind,names,values) in enumerate(TRIPLES):
        names=names.split()
        values=values.split()
        statement,q=STYLES[kind]
        def sentence(x,y):return statement.replace('X',x).replace('Y.',y+'.').replace('as a electrician','as an electrician')
        sentences=[sentence(x,y) for x,y in zip(names,values)]
        # Within a block the evidence stays fixed while the requested person changes.
        for j in range(3):
            a=(i+j)%3
            query=q.replace('X',names[a])
            facts.append(dict(id=f'fact-{i}-{j}',group=kind,block=i,position=a+1,
                query=query,evidence=sentences,target=values[a],claim=sentences[a],person=names[a]))
    assert len(chats)==len(facts)==30
    return chats,facts

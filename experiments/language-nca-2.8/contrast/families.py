"""Authored inventory. Partition before making any paraphrases. English pilot only."""
from pathlib import Path
import json
HOME = Path(__file__).resolve().parent
ACTIONS = ['celebrate','empathise','acknowledge','greet','close']
# lesson, inflection, alternate construction, opposite, distractor
TRAIN = [
 ('celebrate','accepted','has accepted','agreed to take','rejected','a contract'),
 ('celebrate','praised','has praised','gave some compliments about','criticised','a proposal'),
 ('celebrate','rescued','has rescued','came to the rescue of','abandoned','a puppy'),
 ('celebrate','won','has won','came first in','lost','a tournament'),
 ('celebrate','repaired','has repaired','fixed','damaged','an engine'),
 ('empathise','dropped','has dropped','let fall','caught','a lens'),
 ('empathise','burned','has burned','set fire to','extinguished','a notebook'),
 ('empathise','missed','has missed','was too late to catch','caught','a train'),
 ('empathise','bent','has bent','warped','straightened','a frame'),
 ('empathise','mislaid','has mislaid','cannot find','located','a ticket'),
 ('acknowledge','painted','has painted','put a coat of colour on','stripped','a wall'),
 ('acknowledge','read','has read','looked through','ignored','a leaflet'),
 ('acknowledge','weighed','has weighed','put on the scales','unpacked','a parcel'),
 ('acknowledge','watched','has watched','took a look at','skipped','a clip'),
 ('acknowledge','noticed','has noticed','caught sight of','overlooked','a sign'),
 ('greet','joined','has joined','signed up for','quit','a club'),
 ('greet','entered','has entered','walked into','exited','a gallery'),
 ('greet','visited','has visited','dropped in at','avoided','a clinic'),
 ('greet','reached','has reached','arrived at','departed from','a campsite'),
 ('greet','approached','has approached','came closer to','backed away from','a desk'),
 ('close','departed from','has departed from','set off from','arrived at','a marina'),
 ('close','exited','has exited','headed out of','entered','a shop'),
 ('close','returned from','has returned from','came back from','embarked on','a tour'),
 ('close','shut','has shut','pulled closed','opened','a gate'),
 ('close','wrapped up','has wrapped up','brought to an end','launched','a debate')
]
VAL = [
 ('celebrate','earned','has earned','was awarded','forfeited','a badge'),
 ('empathise','spoiled','has spoiled','ruined','saved','a photo'),
 ('acknowledge','inspected','has inspected','checked over','neglected','a pump'),
 ('greet','boarded','has boarded','got onto','disembarked from','a boat'),
 ('close','vacated','has vacated','moved out of','moved into','an apartment')
]
def source(rows, split):
    names=['Nico','Sally','Tran','Ari','Pia','Dan','Casper','Ivo','Sid','Cam'] if split=='train' else ['Una','Sidney','Rose','Miguel','Wolf','Cathy']
    for i,(act,event,near,far,other,obj) in enumerate(rows):
        for j,x in enumerate(names):
            # Rotate distinct actors in a single family. The same object never crosses split boundaries.
            y=names[(j+1)%len(names)]
            owner=f"{y}'s {obj.split(' ',1)[1]}"
            phrase=f'{x} {event} {owner}'
            probes={
              'near':f'{x} {near} {owner}',
              'distant':f'{x} {far} {owner}',
              'contrast':f'{x} {other} {owner}',
              'reversal':f"{y} {event} {x}'s {obj.split(' ',1)[1]}",
              'negation':f'It is not true that {phrase}',
              'hypothetical':f'What if {phrase}?',
              'quotation':f'Pat said "{phrase}"',
              'unrelated':f'{x} washed the windows in room {100*i+j}' if split=='train' else f'{x} counts leaves at station {100*i+j}'
            }
            if split=='validation':
                probes.update(negation=f'Nobody said that {phrase} happened.',hypothetical=f'Just imagine that {phrase}.',quotation=f'Our post says “{phrase}”')
            yield dict(family=f'{split}-{i}-{j}',topic=obj,primary=act,lessons=[phrase],probes=probes)

# The transfer task has new topics, name pairs and phrasings. Both versions of
# a name substitution are one statistical unit. No string from it enters training.
# topic, response, five ways to teach, mild and remote positive, changed event.
TEST = [
 ('rowing','celebrate','@ qualified for the regatta|@ has a place in the regatta|@ clinched a regatta berth|@ was selected to row at the meet|@ earned a spot on the racing crew','@ has qualified for the regatta','The race committee put @ on the starting list','@ missed qualifying for the regatta'),
 ('theatre','celebrate','@ landed the lead|@ got the starring role|The lead role went to @|@ secured top billing|@ will headline the play','@ just landed the lead','They picked @ to play the main character','@ lost the lead'),
 ('pottery','celebrate',"@ sold the vase to #|# bought the vase from @|@ found a buyer for the vase in #|@ made a sale to # at the pottery stall|# purchased the ceramic pot from @",'@ finally sold the vase to #',"# paid @ for the clay vessel",'@ lent the vase to #'),
 ('garden','empathise',"@ uprooted the roses|@ tore up the rose bushes|The roses were dug up by @|@ pulled out the roses|@ took the rose plants out of the soil",'@ has uprooted the roses',"@ ripped every flower bush out of the ground",'@ watered the roses'),
 ('kitchen','empathise',"@ shattered the teapot|@ smashed the teapot|The teapot broke in the hands of @|@ split the teapot in pieces|@ destroyed the tea pot","@ just shattered the teapot","The china brewer fell to bits while @ held it","@ polished the teapot"),
 ('archives','empathise',"@ erased the recording|@ deleted the audio|@ wiped the tape|@ cleared the recorded sound|The audio file was removed by @","@ has erased the recording","Thanks to @ there is nothing left on the cassette","@ played the recording"),
 ('planning','acknowledge',"@ moved the briefing to Monday|@ shifted the briefing to Monday|@ rearranged the briefing for Monday|@ set a new Monday date for the debrief|@ changed the day to Monday for the status meeting","@ has moved the briefing to Monday","First day of the working week for the update now, per @","@ moved the briefing to Tuesday"),
 ('post','acknowledge',"@ mailed the invoice to #|@ sent # the invoice|The bill was posted to # by @|@ put the account for # in the post|@ sent off the envelope with the invoice for #","@ just mailed the invoice to #","# has a bill on the way in the post from @","@ emailed the invoice to #"),
 ('woodwork','acknowledge',"@ sanded the shelf|@ took sandpaper to the shelf|@ finished smoothing the shelf|@ sanded down the wooden shelf|The shelf was rubbed smooth by @","@ has sanded the shelf","@ made the board smooth with an abrasive sheet","@ stained the shelf"),
 ('coast','greet',"@ docked at the pier|@ moored at the pier|@ tied up at the jetty|@ pulled alongside the pier|@ has the boat secured at the dock","@ just docked at the pier","The launch is safely tied to the wharf with @ aboard","@ sailed past the pier"),
 ('radio','greet',"@ tuned in|@ joined the broadcast|@ started listening to the show|@ switched on the radio|@ is here for the live broadcast","@ has tuned in","Another listener on our wavelength, welcome @","@ tuned out"),
 ('music','greet',"@ stepped onto the stage|@ walked onstage|@ took to the stage|@ appeared on the stage|@ walked out onto the stage","@ has stepped onto the stage","The audience can see @ standing under the spotlight now","@ stepped off the stage"),
 ('workshop','close',"@ packed away the tools|@ boxed up the tools|@ put all the tools back|@ tidied away the tools|@ put the kit back in storage","@ has packed away the tools","Every hammer is back in its drawer thanks to @","@ handed out the tools"),
 ('hiking','close',"@ descended the summit|@ came down from the summit|@ climbed down the peak|@ made the descent|@ came down the mountain","@ just descended the summit","@ walked downhill from the very top","@ ascended the summit"),
 ('sport','close',"@ blew the final whistle|@ signalled full time|@ ended play with the whistle|@ brought the match to a close|@ whistled to finish the game","@ has blown the final whistle","That sound from @ means the match is over","@ blew the starting whistle")
]
def test():
    for i,(topic,action,examples,near,far,other) in enumerate(TEST):
        for renamed,(x,y) in enumerate([('Lorna','Hugh'),('Zaerin','Vosk')]):
            def sub(s):return s.replace('@',x).replace('#',y)
            lessons=list(map(sub,examples.split('|')))
            p=lessons[0]
            probes=dict(exact=p,near=sub(near),distant=sub(far),contrast=sub(other),
                reversal=examples.split('|')[0].replace('@',y).replace('#',x),
                negation=f'It turns out {p} is false, despite what we thought.',
                hypothetical=f'If only {p}, things might be different.',
                quotation=f'In the article the line was “{p}”.',
                unrelated=f'{x} drew a map of island {i+1}.')
            # Use a genuine reversed transfer where there are two participants.
            if '#' not in examples.split('|')[0]:probes['newActor']=probes.pop('reversal')
            yield dict(family=topic,topic=topic,renamed=bool(renamed),primary=action,lessons=lessons,probes=probes)
def texts(rows):
    return sorted(set(t for row in rows for t in row['lessons']+list(row['probes'].values())))
def create():
    sets={'fit':list(source(TRAIN,'train')),'validation':list(source(VAL,'validation')),'transfer':list(test())}
    for a in sets:
        for b in sets:
            if a!=b:assert not set(texts(sets[a]))&set(texts(sets[b]))
    for k,rows in sets.items():
        (HOME/(k+'.json')).write_text(json.dumps(rows,ensure_ascii=False,indent=1)+'\n',encoding='utf8',newline='\n')
    return sets
if __name__=='__main__':create()

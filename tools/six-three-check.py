"""Recall 6.3 topic, rephrasing and context tests in the real ZIPP SoftN player.

After npm run build and npm start -- 4203, from the site root run
python -B tools/six-three-check.py --base http://127.0.0.1:4203 --output checks/63/browser
"""
import runpy
from pathlib import Path

HERE = Path(__file__).resolve().parent
profile_check = runpy.run_path(str(HERE/'six-two-check.py'))['check_six_two_conversation']


def threads(x, turn, session, output):
    # Every suggested message is editable. The test sends them as displayed.
    intro = 'I’m based in Perth. Nora calls Cairns home.'
    follow = '#suggestions button'
    topics = ['I’ve been getting into photography.', 'I’m still learning.', 'Let’s talk about music instead.']
    turn(intro, '[data-example=wording]')
    turn('Which city is Nora in?', follow, 'Cairns')
    turn('And me?', follow, 'Perth')
    assert 'Message 1' in x.control('.trace').inner_text()
    print('Passed', session, 'city paraphrases.', flush=True)
    x.reset()
    for i, message in enumerate(topics):
        turn(message, follow if i else '[data-example=topics]', evidence=False)
    turn('What did we talk about first?', follow, 'photography')
    assert 'Message 1' in x.control('.trace').inner_text()
    print('Passed', session, 'topic recap.', flush=True)
    x.reset()
    turn(intro, '[data-example=thread]')
    for message in topics + [
            'Classical music helps me unwind after a busy day. I sometimes put it on during the long bus ride home.',
            'On the weekend I sometimes get off a stop early to take a few photos by the river.']:
        turn(message, follow)
    answer = turn('Back to Nora, where’s home for her?', follow, 'Cairns')
    assert 'Message 1 · outside recent text' in x.control('.trace').inner_text()
    assert '7 exchanges' in x.control('#turns').inner_text()
    assert 'Nora calls Cairns home' in answer['input'][3]
    assert 'Nora calls Cairns home' not in answer['input'][0]
    assert 'Nora lives in Cairns' in answer['input'][0]
    if output:
        x.page.screenshot(path=output/(session+'-thread.png'), full_page=True)
    x.click('[data-result=D] summary')
    assert '6 messages' in x.control('[data-result=D] details p').inner_text()
    x.check()
    x.click('[data-result=D] summary')
    # The original day planner indexes the short excerpt. The player
    # should still show the message number in the full conversation.
    day = turn('It is not Friday but Monday. What is the day now?', '[data-example=plan]', 'Monday')
    assert day['input'][3] != 'None'
    assert 'Message 8' in x.control('.trace').inner_text()
    x.reset()
    assert not x.page.evaluate("chatRoot().querySelector('.trace') !== null")
    assert not x.control('#turns').text_content()
    print('Passed', session, 'new wording, topic switch and return to an omitted turn.', flush=True)


def check_six_three_conversation(player, session, output):
    return profile_check(player, session, output, thread_check=threads)


if __name__ == '__main__':
    runpy.run_path(str(HERE/'six-check.py'),
                   init_globals={'check_six_three_conversation': check_six_three_conversation},
                   run_name='__main__')

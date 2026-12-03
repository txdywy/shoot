import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createBall,stepBall,BOARD_Z,RIM_H,RIM_R,BALL_R,RIM_TUBE} from '../public/js/shot.js';

const contacts = {
  board: [{x:.50,y:3.40,z:BOARD_Z+BALL_R+.002},{x:0,y:0,z:-5}],
  floor: [{x:2,y:BALL_R+.002,z:4},{x:0,y:-5,z:0}],
  rim: [{x:RIM_R+BALL_R+RIM_TUBE+.002,y:RIM_H,z:0},{x:-3,y:0,z:0}],
  net: [{x:0,y:RIM_H+.002,z:0},{x:0,y:-5,z:0}],
};
for (const [type,[position,velocity]] of Object.entries(contacts)) {
  test('live ball physics generates the ' + type + ' sound event', () => {
    const ball = createBall(position,velocity);
    for(let i=0;i<4;i++)stepBall(ball);
    assert.ok(ball.events.some(e=>e.type===type && e.speed>0),JSON.stringify(ball.events));
    if (type==='net') assert.equal(ball.made,true);
  });
}

import assert from 'node:assert/strict';
import test from 'node:test';
import { eigenerPfad } from '../src/lib/bilderbuch/pfad.ts';

test('nur Pfade der eigenen Seite', () => {
  for (const gut of ['/', '/ich', '/rezept/770340o4pvt68m4']) assert.equal(eigenerPfad(gut), gut);
  for (const boese of [null, '', 'ich', '//fremd.example', '/\\fremd.example', '/\t/fremd.example', '/\n/fremd.example', 'https://fremd.example', 'javascript:alert(1)', '/ich\n', '/a//b', '/ich?x=1', '/' + 'a'.repeat(300)]) assert.equal(eigenerPfad(boese), '', String(boese));
});

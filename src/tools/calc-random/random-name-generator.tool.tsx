import { useEffect, useState } from 'react';
import { CalcLayout, NumInput, PickGrid, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { makeRng, type Rng } from '../../lib/calc/random.ts';
import { GoBtn, SeedIn, useKeys } from './common.tsx';

type Kind = 'people' | 'usernames' | 'teams';
type Region = 'india' | 'english' | 'spanish' | 'japanese' | 'mixed';
type Sex = 'any' | 'f' | 'm';
interface S {
  kind: Kind;
  region: Region;
  sex: Sex;
  surname: boolean;
  count: number;
  seed: string;
}

const w = (s: string) => s.split(' ');
const NAMES: Record<Exclude<Region, 'mixed'>, { f: string[]; m: string[]; last: string[] }> = {
  india: {
    f: w('Aanya Aditi Ananya Anika Avni Diya Gauri Ishita Kavya Kiara Meera Myra Neha Nisha Pooja Priya Riya Saanvi Sara Shreya Sneha Tanvi Trisha Vaishnavi Zoya Aarohi Ira Lavanya Mahika Radhika'),
    m: w('Aarav Aditya Advait Arjun Aryan Dhruv Ishaan Kabir Karan Krishna Manav Neel Nikhil Om Pranav Rahul Rohan Sahil Shaurya Siddharth Tanish Varun Vihaan Vivaan Yash Ayaan Dev Reyansh Rudra Atharv'),
    last: w('Sharma Verma Patel Iyer Nair Reddy Rao Gupta Mehta Joshi Kulkarni Deshpande Banerjee Chatterjee Das Singh Kaur Malhotra Kapoor Menon Pillai Shetty Bhat Naidu Agarwal Saxena Pandey Mishra Chauhan Thakur'),
  },
  english: {
    f: w('Olivia Emma Amelia Charlotte Ava Sophia Isla Grace Lily Ella Chloe Freya Evie Hannah Ruby Zoe Lucy Alice Emily Holly Maya Rose Sienna Harper Abigail Ellie Clara Daisy Megan Phoebe'),
    m: w('Oliver George Noah Arthur Leo Harry Jack Charlie Thomas James William Henry Oscar Alfie Jacob Lucas Ethan Samuel Daniel Benjamin Max Isaac Theo Joseph Liam Ryan Adam Callum Owen Finn'),
    last: w('Smith Jones Taylor Brown Williams Wilson Johnson Davies Robinson Wright Thompson Evans Walker White Roberts Green Hall Wood Jackson Clarke Hughes Edwards Harris Lewis Turner Martin Cooper Hill Ward Morris'),
  },
  spanish: {
    f: w('Lucía Sofía Martina María Paula Julia Valeria Emma Daniela Carla Alba Noa Sara Carmen Elena Laura Ana Isabel Claudia Irene Marta Andrea Inés Rocío Beatriz Lola Olivia Vega Nerea Ainhoa'),
    m: w('Hugo Martín Lucas Mateo Leo Daniel Alejandro Pablo Manuel Álvaro Adrián David Mario Enzo Diego Marcos Izan Javier Marco Álex Bruno Oliver Miguel Thiago Antonio Carlos Gonzalo Sergio Iker Rodrigo'),
    last: w('García Rodríguez González Fernández López Martínez Sánchez Pérez Gómez Martín Jiménez Ruiz Hernández Díaz Moreno Muñoz Álvarez Romero Alonso Gutiérrez Navarro Torres Domínguez Vázquez Ramos Gil Ramírez Serrano Blanco Molina'),
  },
  japanese: {
    f: w('Yui Hina Aoi Sakura Mei Rin Yuna Mio Akari Hana Saki Riko Miyu Nanami Kanon Haruka Ayaka Misaki Natsuki Yuka Emi Kaori Momoka Shiori Chihiro Asuka Kaede Nozomi Ami Rena'),
    m: w('Haruto Sota Yuto Riku Hinata Minato Ren Kaito Sora Takumi Yamato Daiki Kenta Shota Ryota Haruki Yuki Kazuki Tsubasa Naoki Hayato Kenji Takeshi Hiroshi Daisuke Yusuke Kota Itsuki Ryo Shun'),
    last: w('Sato Suzuki Takahashi Tanaka Watanabe Ito Yamamoto Nakamura Kobayashi Kato Yoshida Yamada Sasaki Yamaguchi Matsumoto Inoue Kimura Hayashi Shimizu Yamazaki Mori Abe Ikeda Hashimoto Ishikawa Ogawa Fujita Okada Goto Hasegawa'),
  },
};
const ADJ = w('swift quiet brave clever lucky sunny cosmic gentle bold silver golden misty rapid calm witty jolly mighty nimble shiny happy fuzzy crisp eager keen noble proud wild zesty royal humble');
const NOUN = w('falcon tiger otter panda comet maple river pixel ember lotus koala raven cedar meteor badger heron lynx orca sparrow quartz willow coral fox wolf hawk bison crane drift spark pebble');

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

function one(s: S, rng: Rng): string {
  const pick = <T,>(a: T[]) => a[rng.int(0, a.length - 1)];
  if (s.kind === 'usernames') return `${pick(ADJ)}_${pick(NOUN)}${rng.int(1, 999)}`;
  if (s.kind === 'teams') return `The ${cap(pick(ADJ))} ${cap(pick(NOUN))}s`;
  const region = s.region === 'mixed' ? pick(['india', 'english', 'spanish', 'japanese'] as const) : s.region;
  const list = NAMES[region];
  const sex = s.sex === 'any' ? (rng.int(0, 1) ? 'f' : 'm') : s.sex;
  const first = pick(list[sex]);
  return s.surname ? `${first} ${pick(list.last)}` : first;
}

export default function RandomNameGenerator() {
  const [s, set, reset] = useSaved<S>('randname', { kind: 'people', region: 'india', sex: 'any', surname: true, count: 10, seed: '' });
  const [out, setOut] = useState<string[]>([]);
  const n = Number.isFinite(s.count) ? Math.max(1, Math.min(500, Math.round(s.count))) : 10;
  const go = () => {
    const rng = makeRng(s.seed);
    const seen = new Set<string>();
    const list: string[] = [];
    for (let tries = 0; list.length < n && tries < n * 50; tries++) {
      const x = one(s, rng);
      if (!seen.has(x)) {
        seen.add(x);
        list.push(x);
      }
    }
    setOut(list);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(go, [s.kind, s.region, s.sex, s.surname, n, s.seed]);
  useKeys({ Space: go });
  return (
    <CalcLayout
      onReset={reset}
      copy={() => out.join('\n')}
      copyLabel="Copy names"
      panel={
        <>
          {s.kind === 'people' && (
            <>
              <PickGrid label="Names from" value={s.region} onChange={(region) => set({ region })} options={[{ value: 'india', label: 'India' }, { value: 'english', label: 'UK and US' }, { value: 'spanish', label: 'Spanish' }, { value: 'japanese', label: 'Japanese' }, { value: 'mixed', label: 'A mix' }]} />
              <Segmented label="Names for" name="rn-sex" value={s.sex} onChange={(sex) => set({ sex })} options={[{ value: 'any', label: 'Anyone' }, { value: 'f', label: 'Girls' }, { value: 'm', label: 'Boys' }]} />
              <Check label="With a surname" checked={s.surname} onChange={(surname) => set({ surname })} />
            </>
          )}
          <NumInput label="How many" value={s.count} onChange={(count) => set({ count })} integer min={1} max={500} />
          <SeedIn value={s.seed} onChange={(seed) => set({ seed })} />
        </>
      }
    >
      <Segmented label="Make" hideLabel name="rn-kind" value={s.kind} onChange={(kind) => set({ kind })} options={[{ value: 'people', label: 'People' }, { value: 'usernames', label: 'Usernames' }, { value: 'teams', label: 'Team names' }]} />
      <section className="card grid gap-x-4 p-1.5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }} data-names>
        {out.map((x) => (
          <span key={x} className="truncate rounded-md px-2.5 py-1.5 text-[15px]" data-name>
            {x}
          </span>
        ))}
      </section>
      {out.length < n && <p className="m-0 text-[13px] text-ink2">Only {out.length} different names are possible with these choices.</p>}
      <GoBtn onClick={go}>New names</GoBtn>
    </CalcLayout>
  );
}

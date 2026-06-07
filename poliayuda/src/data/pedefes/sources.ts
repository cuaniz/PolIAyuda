import type { PedefesJson } from '@/src/data/pedefes/types';

import Algebra from './Primer_Nivel/Algebra.json';
import ComputacionBasicaI from './Primer_Nivel/Computacion_Basica_I.json';
import DesarrolloHabilidadesPensamiento from './Primer_Nivel/Desarrollo_de_Habilidades_del_Pensamiento.json';
import DesarrolloPersonal from './Primer_Nivel/Desarrollo_Personal.json';
import ExpresionOralEscritaI from './Primer_Nivel/Expresion_Oral_y_Escrita_I.json';
import FilosofiaI from './Primer_Nivel/Filosofia_I.json';
import HistoriaMexicoI from './Primer_Nivel/Historia_de_Mexico_Contemporaneo_I.json';
import InglesI from './Primer_Nivel/Ingles_I.json';
import OrientacionJuvenilI from './Primer_Nivel/Orientacion_Juvenil_y_Profesional_I.json';

import BiologiaBasica from './Segundo_Nivel/Biologia_Basica.json';
import ComputacionBasicaII from './Segundo_Nivel/Computacion_Basica_II.json';
import ExpresionOralEscritaII from './Segundo_Nivel/Expresion_Oral_y_Escrita_II.json';
import FilosofiaII from './Segundo_Nivel/Filosofia_II.json';
import GeometriaTrigonometria from './Segundo_Nivel/Geometria_y_Trigonometria.json';
import HistoriaMexicoII from './Segundo_Nivel/Historia_de_Mexico_Contemporaneo_II.json';
import InglesII from './Segundo_Nivel/Ingles_II.json';
import OrientacionJuvenilII from './Segundo_Nivel/Orientacion_Juvenil_y_Profesional_II.json';

export type PedefesSource = {
  id: string;
  nombre: string;
  semestre: number;
  data: PedefesJson;
};

export const PEDEFES_SOURCES: PedefesSource[] = [
  {
    id: 'sub_algebra',
    nombre: 'Álgebra',
    semestre: 1,
    data: Algebra as PedefesJson,
  },
  {
    id: 'sub_computacion_basica_i',
    nombre: 'Computación Básica I',
    semestre: 1,
    data: ComputacionBasicaI as PedefesJson,
  },
  {
    id: 'sub_desarrollo_habilidades_pensamiento',
    nombre: 'Desarrollo de Habilidades del Pensamiento',
    semestre: 1,
    data: DesarrolloHabilidadesPensamiento as PedefesJson,
  },
  {
    id: 'sub_desarrollo_personal',
    nombre: 'Desarrollo Personal',
    semestre: 1,
    data: DesarrolloPersonal as PedefesJson,
  },
  {
    id: 'sub_expresion_oral_escrita_i',
    nombre: 'Expresión Oral y Escrita I',
    semestre: 1,
    data: ExpresionOralEscritaI as PedefesJson,
  },
  {
    id: 'sub_filosofia_i',
    nombre: 'Filosofía I',
    semestre: 1,
    data: FilosofiaI as PedefesJson,
  },
  {
    id: 'sub_historia_mexico_contemporaneo_i',
    nombre: 'Historia de México Contemporáneo I',
    semestre: 1,
    data: HistoriaMexicoI as PedefesJson,
  },
  {
    id: 'sub_ingles_i',
    nombre: 'Inglés I',
    semestre: 1,
    data: InglesI as PedefesJson,
  },
  {
    id: 'sub_orientacion_juvenil_profesional_i',
    nombre: 'Orientación Juvenil y Profesional I',
    semestre: 1,
    data: OrientacionJuvenilI as PedefesJson,
  },
  {
    id: 'sub_biologia_basica',
    nombre: 'Biología Básica',
    semestre: 2,
    data: BiologiaBasica as PedefesJson,
  },
  {
    id: 'sub_computacion_basica_ii',
    nombre: 'Computación Básica II',
    semestre: 2,
    data: ComputacionBasicaII as PedefesJson,
  },
  {
    id: 'sub_expresion_oral_escrita_ii',
    nombre: 'Expresión Oral y Escrita II',
    semestre: 2,
    data: ExpresionOralEscritaII as PedefesJson,
  },
  {
    id: 'sub_filosofia_ii',
    nombre: 'Filosofía II',
    semestre: 2,
    data: FilosofiaII as PedefesJson,
  },
  {
    id: 'sub_geometria_trigonometria',
    nombre: 'Geometría y Trigonometría',
    semestre: 2,
    data: GeometriaTrigonometria as PedefesJson,
  },
  {
    id: 'sub_historia_mexico_contemporaneo_ii',
    nombre: 'Historia de México Contemporáneo II',
    semestre: 2,
    data: HistoriaMexicoII as PedefesJson,
  },
  {
    id: 'sub_ingles_ii',
    nombre: 'Inglés II',
    semestre: 2,
    data: InglesII as PedefesJson,
  },
  {
    id: 'sub_orientacion_juvenil_profesional_ii',
    nombre: 'Orientación Juvenil y Profesional II',
    semestre: 2,
    data: OrientacionJuvenilII as PedefesJson,
  },
];

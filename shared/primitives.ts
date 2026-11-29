export type Id = string;
export type Token = string;
export type Hash = string;
export type U53 = number;
export type Positive = number;
export type Wall = number;
export type Pixels = string;
export type Cell = [index: number, color: number];
export type Cells = Cell[];
export interface Checkpoint { revision: U53; hash: Hash }
export interface GridState extends Checkpoint { pixels: Pixels }

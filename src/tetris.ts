import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { dirname } from "path";
import { emitKeypressEvents } from "readline";

const SQUARE = {
  Occupied: "🟩",
  Unoccupied: "⬛",
};

interface HighScore {
  username: string;
  score: number;
}

const BORDER = {
  TopLeft: "╔",
  TopRight: "╗",
  BottomLeft: "╚",
  BottomRight: "╝",
  Horizontal: "══",
  Vertical: "║",
};

type Shape = Array<Array<number>>;
type Board = Array<Array<number>>;
type Coordinates = { x: number; y: number };

interface Shapes {
  I: Shape;
  J: Shape;
  L: Shape;
  O: Shape;
  Z: Shape;
  T: Shape;
  S: Shape;
}

const SHAPES: Shapes = {
  I: [[1], [1], [1], [1]],
  J: [
    [0, 1],
    [0, 1],
    [1, 1],
  ],
  L: [
    [1, 0],
    [1, 0],
    [1, 1],
  ],
  O: [
    [1, 1],
    [1, 1],
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
  ],
  T: [
    [0, 1, 0],
    [1, 1, 1],
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
  ],
};

const MAX_HIGH_SCORES = 10;

export interface GameConfig {
  boardSize: number;
  fps: number;
  initalSpeed: number;
  debug?: boolean;
}

const DB_PATH = "db/db.json";

export class Tetris {
  private board: Board;
  private boardSize: number;
  private shape: Shape | null = null;
  private coordinates: Coordinates | null = null;

  private config: GameConfig;

  private movementSpeed = 1;
  private gameSpeed = 1;

  private score: number = 0;
  private highScore: HighScore | null = null;
  private highScores: Array<HighScore> = [];

  constructor(config: GameConfig) {
    this.config = config;

    this.boardSize = this.config.boardSize + 2;
    this.board = this.initializeBoard();

    this.loadHighScores();
  }

  private loadHighScores(): void {
    try {
      const dbDir = dirname(DB_PATH);
      if (!existsSync(dbDir)) {
        mkdirSync(dbDir, { recursive: true });
      }

      if (!existsSync(DB_PATH)) {
        this.saveHighScores([]);
        this.highScores = [];
        this.highScore = null;
        return;
      }

      const rawDb = readFileSync(DB_PATH, "utf8");
      const highScores = JSON.parse(rawDb) as HighScore[];

      const highScore: HighScore | null = highScores.reduce((acc: HighScore | null, curr) => {
        if (acc) {
          return acc.score > curr.score ? acc : curr;
        } else {
          return curr;
        }
      }, null);

      this.highScore = highScore;
      this.highScores = highScores;
    } catch (error) {
      console.warn("Warning: Could not load high scores");
      this.highScores = [];
      this.highScore = null;
    }
  }

  private saveHighScores(scores: HighScore[]): void {
    try {
      writeFileSync(DB_PATH, JSON.stringify(scores, null, 2));
    } catch (error) {
      console.warn("Warning: Could not save high scores:", error);
    }
  }

  private get isDebugMode() {
    return this.config.debug;
  }

  start() {
    this.shape = this.getRandomShape();
    this.coordinates = this.getInitialCoordinates(this.shape);

    this.setupKeyBindings();

    if (!this.isDebugMode) {
      setInterval(() => this.run(), 1000 / this.config.fps);
    }
  }

  private run() {
    if (this.canMoveDown()) {
      this.moveDown();
    } else {
      this.mergeBoardAndPiece();
      this.shape = this.getRandomShape();
      this.coordinates = this.getInitialCoordinates(this.shape);

      if (this.isGameOver()) {
        this.handleGameOver();
        console.log("\n💀 GAME OVER!");
        process.exit();
      }
    }

    this.clearScreen();
    this.printScore();
    this.printBoard();
  }

  private clearScreen() {
    if (!this.isDebugMode) console.clear();
  }

  private printScore() {
    let scoreStr = `Score: ${this.score}`;
    if (this.highScore) scoreStr += `\t 👑 High score: ${this.highScore.username} (${this.highScore.score}) `;
    console.log(scoreStr);
  }

  private printBoard() {
    const currentBoard = structuredClone(this.board);

    if (this.shape && this.coordinates) this.placeShapeOnBoard(currentBoard, this.shape, this.coordinates);

    const boardStr = this.renderBoard(currentBoard);

    console.log(boardStr);
  }

  private renderBoard(board: Board): string {
    let boardStr = "";

    for (let i = 0; i < this.boardSize; i++) {
      for (let j = 0; j < this.boardSize; j++) {
        boardStr += this.getCellDisplay(board, i, j);
      }
      boardStr += "\n";
    }

    return boardStr;
  }

  private getCellDisplay(board: Board, row: number, col: number): string {
    if (this.isBorderCell(row, col)) {
      return this.getBorderChar(row, col);
    }

    if (board[row]?.[col] === 1) {
      return SQUARE.Occupied;
    }

    return SQUARE.Unoccupied;
  }

  private isBorderCell(row: number, col: number): boolean {
    return row === 0 || row === this.boardSize - 1 || col === 0 || col === this.boardSize - 1;
  }

  private getBorderChar(row: number, col: number): string {
    const last = this.boardSize - 1;

    // Corner cases
    if (row === 0 && col === 0) return BORDER.TopLeft;
    if (row === 0 && col === last) return BORDER.TopRight;
    if (row === last && col === 0) return BORDER.BottomLeft;
    if (row === last && col === last) return BORDER.BottomRight;

    // Edge cases
    if (row === 0 || row === last) return BORDER.Horizontal;
    if (col === 0 || col === last) return BORDER.Vertical;

    // This should never happen, but return something safe
    return BORDER.Vertical;
  }

  private initializeBoard(): Board {
    const board: Board = Array.from({ length: this.boardSize }, () => Array.from({ length: this.boardSize }, () => 0));

    // Set up borders: top, bottom, left, right walls
    for (let i = 0; i < this.boardSize; i++) {
      const currentRow = board[i];
      if (currentRow) {
        for (let j = 0; j < this.boardSize; j++) {
          if (i === 0 || i === this.boardSize - 1 || j === 0 || j === this.boardSize - 1) {
            currentRow[j] = 1;
          }
        }
      }
    }

    return board;
  }

  /* Shapes */
  private getRandomShape(): Shape {
    const shapes = Object.values(SHAPES);
    return shapes[Math.floor(Math.random() * shapes.length)];
  }

  private getInitialCoordinates(shape: Shape): Coordinates {
    const y = 1;
    const firstRow = shape[0];
    const shapeWidth = firstRow ? firstRow.length : 0;
    const x = Math.floor((this.boardSize - shapeWidth) / 2);
    return { x, y };
  }

  /* Movements */
  private moveLeft(step: number = this.movementSpeed) {
    if (this.coordinates) this.coordinates.x -= step;
  }

  private moveRight(step: number = this.movementSpeed) {
    if (this.coordinates) this.coordinates.x += step;
  }

  private moveDown(step: number = this.movementSpeed) {
    if (this.coordinates) this.coordinates.y += step;
  }

  /* Rotations */
  private rotateClockwise(shape: Shape): Shape {
    /**
     * To rotate clockwise :
     * 1. Transpose
     * 2. Reverse each row
     */
    const rows: number = shape.length;
    const cols: number = shape[0]?.length ?? 0;
    const rotated: Shape = [];

    for (let j = 0; j < cols; j++) {
      rotated[j] = [];
      for (let i = rows - 1; i >= 0; i--) {
        rotated[j]?.push(shape[i]?.[j] ?? 0);
      }
    }

    return rotated;
  }

  private rotateAntiClockwise(shape: Shape): Shape {
    /**
     * To rotate anti-clockwise, rotate clockwise x 3 (90 deg x 3 = 270 deg)
     */
    return this.rotateClockwise(this.rotateClockwise(this.rotateClockwise(shape)));
  }

  /* Game */
  private mergeBoardAndPiece() {
    let currentBoard = this.board;

    if (this.shape && this.coordinates) {
      currentBoard = this.placeShapeOnBoard(this.board, this.shape, this.coordinates);
    }

    const filledRow = Array.from({ length: this.boardSize }, () => 1);

    let filledRows: Array<number> = [];

    // After merging, remove completely filled rows if any
    for (let i = 0; i < this.boardSize; i++) {
      // Border lines
      if (i === 0 || i === this.boardSize - 1) continue;

      if (JSON.stringify(filledRow) === JSON.stringify(currentBoard[i])) {
        filledRows.push(i);
      }
    }

    currentBoard = currentBoard.filter((_row, idx) => filledRows.indexOf(idx) === -1);

    const emptyRows = Array.from({ length: filledRows.length }, () => Array.from({ length: this.boardSize }, () => 0));
    for (const row of emptyRows) {
      row[0] = 1;
      row[row.length - 1] = 1;
    }

    currentBoard = [
      currentBoard[0]!,
      // Adding new empty rows in start to compensate
      ...emptyRows,
      // Removing filled rows
      ...currentBoard.slice(1),
    ];

    this.score += filledRows.length * 1;

    this.board = !currentBoard.length ? this.initializeBoard() : currentBoard;
  }

  private placeShapeOnBoard(board: Board, shape: Shape, coordinates: Coordinates) {
    for (let i = 0; i < shape.length; i++) {
      const currentRow = shape[i];
      if (currentRow) {
        for (let j = 0; j < currentRow.length; j++) {
          if (currentRow[j] === 1) {
            const boardY = coordinates.y + i;
            const boardX = coordinates.x + j;

            // Only place if within bounds
            if (boardY >= 0 && boardY < this.boardSize && boardX >= 0 && boardX < this.boardSize) {
              const targetRow = board[boardY];
              if (targetRow) {
                targetRow[boardX] = 1;
              }
            }
          }
        }
      }
    }

    return board;
  }

  private setupKeyBindings() {
    emitKeypressEvents(process.stdin);
    process.stdin.setRawMode(true);
    process.stdin.on("keypress", (_str, key) => {
      if (!key) return;

      if (key.sequence === "q" && this.isDebugMode) {
        this.run();
        return;
      }

      if (key.sequence === "\u0003") {
        console.log("\nExiting program.");
        process.exit();
      }

      if (key.sequence === "\u001b") {
        console.log("\nQuitting.");
        process.exit();
      }

      switch (key.name) {
        case "w":
        case "up":
          if (this.shape && this.canRotateClockwise()) this.shape = this.rotateClockwise(this.shape);
          break;

        case "a":
        case "left":
          if (this.canMoveLeft()) this.moveLeft();
          break;

        case "s":
        case "down":
          if (this.canMoveDown()) this.moveDown();
          break;

        case "d":
        case "right":
          if (this.canMoveRight()) this.moveRight();
          break;

        default:
      }
    });

    process.stdin.resume();
  }

  private isGameOver() {
    return !this.canMoveDown() && this.coordinates && this.coordinates.y <= 1;
  }

  private handleGameOver() {
    console.log("\nGame Over!");
    console.log(`Your final score: ${this.score}`);

    const username = `Player-${this.score}`;

    const newHighScore: HighScore = { username, score: this.score };

    if (!this.highScore || this.score > this.highScore.score) {
      this.highScore = newHighScore;
      console.log("🏆 New high score!");
    }

    this.highScores.push(newHighScore);
    this.highScores.sort((a, b) => b.score - a.score);

    this.highScores = this.highScores.slice(0, MAX_HIGH_SCORES);

    this.saveHighScores(this.highScores);

    console.log("\nTop Scores:");
    this.highScores.slice(0, MAX_HIGH_SCORES).forEach((score, index) => {
      console.log(`${index + 1}. ${score.username}: ${score.score}`);
    });
  }

  /* Validations */
  private isWithinBounds(x: number, y: number): boolean {
    return x >= 0 && x < this.boardSize && y >= 0 && y < this.boardSize;
  }

  private isOverlapping(board: Board, shape: Shape, coordinates: Coordinates): boolean {
    return !this.isValidPositionOnBoard(board, shape, coordinates);
  }

  private isValidPositionOnBoard(board: Board, shape: Shape, coordinates: Coordinates): boolean {
    for (let i = 0; i < shape.length; i++) {
      const currentRow = shape[i];
      if (currentRow) {
        for (let j = 0; j < currentRow.length; j++) {
          if (currentRow[j] === 1) {
            const boardY = coordinates.y + i;
            const boardX = coordinates.x + j;

            // Check bounds first
            if (!this.isWithinBounds(boardX, boardY)) {
              return false;
            }

            // Check if occupied
            if (board[boardY]?.[boardX] === 1) {
              return false;
            }
          }
        }
      }
    }
    return true;
  }

  private canMoveLeft(): boolean {
    if (!this.coordinates || !this.shape) return false;

    const newCoordinates = { y: this.coordinates.y, x: this.coordinates.x - 1 };

    return !this.isOverlapping(this.board, this.shape, newCoordinates);
  }

  private canMoveRight(): boolean {
    if (!this.coordinates || !this.shape) return false;

    const newCoordinates = { y: this.coordinates.y, x: this.coordinates.x + 1 };

    return !this.isOverlapping(this.board, this.shape, newCoordinates);
  }

  private canMoveDown(): boolean {
    if (!this.coordinates || !this.shape) return false;

    const newCoordinates = { y: this.coordinates.y + 1, x: this.coordinates.x };

    return !this.isOverlapping(this.board, this.shape, newCoordinates);
  }

  private canRotateClockwise(): boolean {
    if (!this.coordinates || !this.shape) return false;

    const shape = structuredClone(this.rotateClockwise(this.shape));

    return !this.isOverlapping(this.board, shape, this.coordinates);
  }

  private canRotateAntiClockwise(): boolean {
    if (!this.coordinates || !this.shape) return false;

    const shape = structuredClone(this.rotateAntiClockwise(this.shape));

    return !this.isOverlapping(this.board, shape, this.coordinates);
  }
}

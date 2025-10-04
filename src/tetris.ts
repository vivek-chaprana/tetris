import { writeFileSync } from "fs";
import { emitKeypressEvents } from "readline";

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

export interface GameConfig {
  boardSize: number;
  fps: number;
  initalSpeed: number;
}

export class Tetris {
  private board: Board;
  private boardSize: number;
  private shape: Shape | null = null;
  private coordinates: Coordinates | null = null;

  private config: GameConfig;

  private movementSpeed = 1;
  private gameSpeed = 1;

  constructor(config: GameConfig) {
    this.config = config;

    this.boardSize = this.config.boardSize + 2;
    this.board = this.initializeBoard();
  }

  start() {
    this.shape = this.getRandomShape();
    this.coordinates = this.getInitialCoordinates(this.shape);

    this.setupKeyBindings();

    setInterval(() => {
      if (this.canMoveDown()) {
        this.moveDown();
      } else {
        this.mergeBoardAndPiece();
        this.shape = this.getRandomShape();
        this.coordinates = this.getInitialCoordinates(this.shape);
      }

      this.printBoard();
    }, 1000 / this.config.fps);
  }

  private printBoard() {
    const currentBoard = structuredClone(this.board);

    if (this.shape && this.coordinates) this.placeShapeOnBoard(currentBoard, this.shape, this.coordinates);

    let boardStr: string = "";

    for (let i = 0; i < this.boardSize; i++) {
      for (let j = 0; j < this.boardSize; j++) {
        if (currentBoard[i]?.[j] === 1) {
          boardStr += "*";
        } else {
          boardStr += " ";
        }
      }
      boardStr += "\n";
    }

    console.clear();
    console.log(boardStr);
  }

  private initializeBoard(): Board {
    const board: Board = Array.from({ length: this.boardSize }, () => Array.from({ length: this.boardSize }, () => 0));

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

    // writeFileSync(
    //   Date.now().toString() + "data.json",
    //   JSON.stringify({
    //     prev: this.board,
    //     new: currentBoard,
    //     emptyRows,
    //   })
    // );

    this.board = !currentBoard.length ? this.initializeBoard() : currentBoard;
  }

  private placeShapeOnBoard(board: Board, shape: Shape, coordinates: Coordinates) {
    for (let i = 0; i < shape.length; i++) {
      const currentRow = shape[i];
      if (currentRow) {
        for (let j = 0; j < currentRow.length; j++) {
          const targetRow = board[coordinates.y + i];
          if (targetRow) {
            targetRow[coordinates.x + j] = currentRow[j] || this.board[coordinates.y + i]?.[coordinates.x + j] || 0;
          }
        }
      }
    }

    return board;
  }

  private setupKeyBindings() {
    emitKeypressEvents(process.stdin);
    process.stdin.setRawMode(true);
    process.stdin.on("keypress", (str, key) => {
      if (key.sequence === "\u0003") {
        console.log("\nExiting program.");
        process.exit();
      }

      if (key) {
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
      }

      if (str === "q") {
        console.log("\nQuitting.");
        process.exit();
      }
    });

    process.stdin.resume();
  }

  private isGameOver() {
    return !this.canMoveDown() && this.coordinates?.x === 0;
  }

  /* Validations */
  private isOverlapping(board: Board, shape: Shape, coordinates: Coordinates): boolean {
    for (let i = 0; i < shape.length; i++) {
      const currentRow = shape[i];
      if (currentRow) {
        for (let j = 0; j < currentRow.length; j++) {
          const occupiedInShape = shape[i]?.[j] === 1;
          const occupiedInBoard = board[coordinates.x + i]?.[coordinates.y + j] === 1;
          if (occupiedInBoard && occupiedInShape) return true;
        }
      }
    }

    return false;
  }

  private canMoveLeft(): boolean {
    if (!this.coordinates || !this.shape) return false;

    const coordinates = structuredClone(this.coordinates);
    coordinates.x--;

    return !this.isOverlapping(this.board, this.shape, coordinates);
  }

  private canMoveRight(): boolean {
    if (!this.coordinates || !this.shape) return false;

    const coordinates = structuredClone(this.coordinates);
    coordinates.x++;

    return !this.isOverlapping(this.board, this.shape, coordinates);
  }

  private canMoveDown(): boolean {
    if (!this.coordinates || !this.shape) return false;

    const coordinates = structuredClone(this.coordinates);
    coordinates.y++;

    return !this.isOverlapping(this.board, this.shape, coordinates);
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

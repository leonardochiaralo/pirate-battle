/** Reuses display objects instead of creating and destroying them during combat. */
export class Pool<T> {
  private readonly free: T[] = [];
  private readonly create: () => T;

  constructor(create: () => T) {
    this.create = create;
  }

  acquire(): T {
    return this.free.pop() ?? this.create();
  }

  release(item: T): void {
    this.free.push(item);
  }

  get idle(): number {
    return this.free.length;
  }
}

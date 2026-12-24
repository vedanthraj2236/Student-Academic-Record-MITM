/**
 * Real Binary Search Tree (BST) indexed by normalized Student Roll No / ID
 * (e.g., 25IC041, 25IC042, 25IC043, CSE2023001).
 *
 * Supports:
 * - Duplicate-ID rejection
 * - Insert, Search, and Delete (leaf, 1-child, 2-child via inorder successor)
 * - In-order traversal returning records in ascending normalized ID order
 * - Full traversal telemetry (comparisons, hops, direction path, height, balance/skew)
 */

export interface TreeStep {
  nodeKey: string;
  direction: 'root' | 'left' | 'right' | 'match';
  comparison: number; // <0 target < node, 0 match, >0 target > node
}

export type DeleteCase = 'leaf' | 'one-child' | 'two-children' | 'not-found';

export interface BstSearchResult<T> {
  found: boolean;
  normalizedKey: string;
  record: T | null;
  comparisons: number;
  hops: number;
  path: TreeStep[];
  visitedKeys: string[];
  treeHeight: number;
  nodeCount: number;
}

export interface BstInsertResult {
  inserted: boolean;
  duplicate: boolean;
  normalizedKey: string;
  comparisons: number;
  hops: number;
  path: TreeStep[];
  treeHeight: number;
}

export interface BstDeleteResult<T> {
  deleted: boolean;
  normalizedKey: string;
  caseType: DeleteCase;
  replacedByKey: string | null;
  removedRecord: T | null;
  comparisons: number;
  hops: number;
  path: TreeStep[];
  treeHeight: number;
}

export interface TreeTelemetry {
  nodeCount: number;
  height: number; // number of edges on longest root->leaf path + 1 (node-based height: empty=0, single=1)
  minLeafDepth: number;
  idealHeight: number; // ceil(log2(n + 1)) for a perfectly balanced BST
  skewRatio: number; // height / idealHeight (1.0 = optimal, approaching n/log2(n) = skewed)
  rootKey: string | null;
  leftSubtreeSize: number;
  rightSubtreeSize: number;
  rootBalanceFactor: number; // height(left) - height(right)
  maxAbsBalanceFactor: number; // worst |height(L) - height(R)| across all nodes
  sequentialRunMax: number; // longest strictly increasing run in insertion order
  isSkewed: boolean;
  skewWarning: string | null;
  insertionOrderSample: string[];
  sortedSample: string[];
}

interface BstNode<T> {
  key: string;
  value: T;
  left: BstNode<T> | null;
  right: BstNode<T> | null;
}

/**
 * Normalizes a student ID / roll number for consistent BST ordering and duplicate rejection.
 * Example: "  25ic 041 " -> "25IC041".
 */
export function normalizeStudentId(raw: string): string {
  return raw.trim().replace(/\s+/g, '').toUpperCase();
}

/**
 * Compares two normalized student IDs lexicographically (ASCII/code-point order)
 * so 25IC041 < 25IC042 < 25IC043 deterministically.
 */
export function compareIds(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export class StudentBST<T> {
  private root: BstNode<T> | null = null;
  private count = 0;
  private insertionHistory: string[] = [];

  get size(): number {
    return this.count;
  }

  clear(): void {
    this.root = null;
    this.count = 0;
    this.insertionHistory = [];
  }

  /** Inserts a record keyed by normalized ID. Rejects duplicate IDs. */
  insert(rawId: string, value: T): BstInsertResult {
    const key = normalizeStudentId(rawId);
    const path: TreeStep[] = [];
    let comparisons = 0;

    if (!this.root) {
      this.root = { key, value, left: null, right: null };
      this.count = 1;
      this.insertionHistory.push(key);
      path.push({ nodeKey: key, direction: 'root', comparison: 0 });
      return {
        inserted: true,
        duplicate: false,
        normalizedKey: key,
        comparisons: 0,
        hops: 0,
        path,
        treeHeight: 1,
      };
    }

    let current: BstNode<T> = this.root;
    let hops = 0;
    while (true) {
      const cmp = compareIds(key, current.key);
      comparisons += 1;

      if (cmp === 0) {
        path.push({ nodeKey: current.key, direction: 'match', comparison: 0 });
        return {
          inserted: false,
          duplicate: true,
          normalizedKey: key,
          comparisons,
          hops,
          path,
          treeHeight: this.getHeight(),
        };
      }

      if (cmp < 0) {
        path.push({ nodeKey: current.key, direction: 'left', comparison: cmp });
        hops += 1;
        if (!current.left) {
          current.left = { key, value, left: null, right: null };
          this.count += 1;
          this.insertionHistory.push(key);
          path.push({ nodeKey: key, direction: 'match', comparison: 0 });
          return {
            inserted: true,
            duplicate: false,
            normalizedKey: key,
            comparisons,
            hops,
            path,
            treeHeight: this.getHeight(),
          };
        }
        current = current.left;
      } else {
        path.push({ nodeKey: current.key, direction: 'right', comparison: cmp });
        hops += 1;
        if (!current.right) {
          current.right = { key, value, left: null, right: null };
          this.count += 1;
          this.insertionHistory.push(key);
          path.push({ nodeKey: key, direction: 'match', comparison: 0 });
          return {
            inserted: true,
            duplicate: false,
            normalizedKey: key,
            comparisons,
            hops,
            path,
            treeHeight: this.getHeight(),
          };
        }
        current = current.right;
      }
    }
  }

  /** Searches the BST for a student ID and records exact comparisons, hops, and traversal path. */
  search(rawId: string): BstSearchResult<T> {
    const key = normalizeStudentId(rawId);
    const path: TreeStep[] = [];
    const visitedKeys: string[] = [];
    let current = this.root;
    let comparisons = 0;
    let hops = 0;

    while (current) {
      visitedKeys.push(current.key);
      const cmp = compareIds(key, current.key);
      comparisons += 1;

      if (cmp === 0) {
        path.push({ nodeKey: current.key, direction: 'match', comparison: 0 });
        return {
          found: true,
          normalizedKey: key,
          record: current.value,
          comparisons,
          hops,
          path,
          visitedKeys,
          treeHeight: this.getHeight(),
          nodeCount: this.count,
        };
      }

      if (cmp < 0) {
        path.push({ nodeKey: current.key, direction: 'left', comparison: cmp });
        current = current.left;
      } else {
        path.push({ nodeKey: current.key, direction: 'right', comparison: cmp });
        current = current.right;
      }
      if (current) hops += 1;
    }

    return {
      found: false,
      normalizedKey: key,
      record: null,
      comparisons,
      hops,
      path,
      visitedKeys,
      treeHeight: this.getHeight(),
      nodeCount: this.count,
    };
  }

  /** Replaces an existing node's payload in place when non-key attributes are edited. */
  update(rawId: string, value: T): boolean {
    const key = normalizeStudentId(rawId);
    let current = this.root;
    while (current) {
      const cmp = compareIds(key, current.key);
      if (cmp === 0) {
        current.value = value;
        return true;
      }
      current = cmp < 0 ? current.left : current.right;
    }
    return false;
  }

  /**
   * Deletes a node by normalized ID handling all 3 canonical BST cases:
   * - leaf (0 children): detach node
   * - one-child: promote single child
   * - two-children: replace with inorder successor (min node in right subtree), then remove successor
   */
  delete(rawId: string): BstDeleteResult<T> {
    const key = normalizeStudentId(rawId);
    const path: TreeStep[] = [];
    let comparisons = 0;
    let hops = 0;
    let caseType: DeleteCase = 'not-found';
    let replacedByKey: string | null = null;
    let removedRecord: T | null = null;
    let deleted = false;

    const findMin = (node: BstNode<T>): BstNode<T> => {
      let cur = node;
      while (cur.left) cur = cur.left;
      return cur;
    };

    const removeNode = (node: BstNode<T> | null, targetKey: string, trace: boolean): BstNode<T> | null => {
      if (!node) return null;
      const cmp = compareIds(targetKey, node.key);
      if (trace) comparisons += 1;

      if (cmp < 0) {
        if (trace) {
          path.push({ nodeKey: node.key, direction: 'left', comparison: cmp });
          if (node.left) hops += 1;
        }
        node.left = removeNode(node.left, targetKey, trace);
        return node;
      }

      if (cmp > 0) {
        if (trace) {
          path.push({ nodeKey: node.key, direction: 'right', comparison: cmp });
          if (node.right) hops += 1;
        }
        node.right = removeNode(node.right, targetKey, trace);
        return node;
      }

      // Match found
      if (trace) {
        path.push({ nodeKey: node.key, direction: 'match', comparison: 0 });
        deleted = true;
        removedRecord = node.value;
      }

      if (!node.left && !node.right) {
        if (trace) caseType = 'leaf';
        return null;
      }
      if (!node.left) {
        if (trace) {
          caseType = 'one-child';
          replacedByKey = node.right!.key;
        }
        return node.right;
      }
      if (!node.right) {
        if (trace) {
          caseType = 'one-child';
          replacedByKey = node.left.key;
        }
        return node.left;
      }

      // Two children -> inorder successor (smallest key in right subtree)
      const successor = findMin(node.right);
      if (trace) {
        caseType = 'two-children';
        replacedByKey = successor.key;
      }
      node.key = successor.key;
      node.value = successor.value;
      node.right = removeNode(node.right, successor.key, false);
      return node;
    };

    this.root = removeNode(this.root, key, true);
    if (deleted) {
      this.count -= 1;
      const idx = this.insertionHistory.indexOf(key);
      if (idx !== -1) this.insertionHistory.splice(idx, 1);
    }

    return {
      deleted,
      normalizedKey: key,
      caseType,
      replacedByKey,
      removedRecord,
      comparisons,
      hops,
      path,
      treeHeight: this.getHeight(),
    };
  }

  /** Returns all records sorted strictly by ascending normalized ID via BST in-order traversal. */
  inOrder(): T[] {
    const result: T[] = [];
    const traverse = (node: BstNode<T> | null): void => {
      if (!node) return;
      traverse(node.left);
      result.push(node.value);
      traverse(node.right);
    };
    traverse(this.root);
    return result;
  }

  /** Returns all keys in ascending order via BST in-order traversal. */
  inOrderKeys(): string[] {
    const keys: string[] = [];
    const traverse = (node: BstNode<T> | null): void => {
      if (!node) return;
      traverse(node.left);
      keys.push(node.key);
      traverse(node.right);
    };
    traverse(this.root);
    return keys;
  }

  private nodeHeight(node: BstNode<T> | null): number {
    if (!node) return 0;
    return 1 + Math.max(this.nodeHeight(node.left), this.nodeHeight(node.right));
  }

  private subtreeCount(node: BstNode<T> | null): number {
    if (!node) return 0;
    return 1 + this.subtreeCount(node.left) + this.subtreeCount(node.right);
  }

  getHeight(): number {
    return this.nodeHeight(this.root);
  }

  /** Computes structural balance, skew metrics, and sequential-ID skew diagnostics. */
  getTelemetry(): TreeTelemetry {
    const n = this.count;
    if (n === 0 || !this.root) {
      return {
        nodeCount: 0,
        height: 0,
        minLeafDepth: 0,
        idealHeight: 0,
        skewRatio: 1,
        rootKey: null,
        leftSubtreeSize: 0,
        rightSubtreeSize: 0,
        rootBalanceFactor: 0,
        maxAbsBalanceFactor: 0,
        sequentialRunMax: 0,
        isSkewed: false,
        skewWarning: null,
        insertionOrderSample: [],
        sortedSample: [],
      };
    }

    let maxAbsBalance = 0;
    const heightAndBalance = (node: BstNode<T> | null): number => {
      if (!node) return 0;
      const lh = heightAndBalance(node.left);
      const rh = heightAndBalance(node.right);
      const bf = Math.abs(lh - rh);
      if (bf > maxAbsBalance) maxAbsBalance = bf;
      return 1 + Math.max(lh, rh);
    };

    const height = heightAndBalance(this.root);
    const leftHeight = this.nodeHeight(this.root.left);
    const rightHeight = this.nodeHeight(this.root.right);
    const rootBalanceFactor = leftHeight - rightHeight;
    const leftSubtreeSize = this.subtreeCount(this.root.left);
    const rightSubtreeSize = this.subtreeCount(this.root.right);

    const minDepth = (node: BstNode<T> | null): number => {
      if (!node) return Infinity;
      if (!node.left && !node.right) return 1;
      return 1 + Math.min(minDepth(node.left), minDepth(node.right));
    };

    const minLeafDepth = minDepth(this.root);
    const idealHeight = Math.ceil(Math.log2(n + 1));
    const skewRatio = idealHeight > 0 ? Math.round((height / idealHeight) * 100) / 100 : 1;

    // Detect longest strictly increasing sequential insertion run (e.g. 25IC041 -> 25IC042 -> 25IC043)
    let sequentialRunMax = 1;
    let curRun = 1;
    for (let i = 1; i < this.insertionHistory.length; i += 1) {
      if (compareIds(this.insertionHistory[i], this.insertionHistory[i - 1]) > 0) {
        curRun += 1;
        if (curRun > sequentialRunMax) sequentialRunMax = curRun;
      } else {
        curRun = 1;
      }
    }

    const isSkewed = skewRatio >= 1.6 || maxAbsBalance >= 3 || (n >= 3 && sequentialRunMax >= 3);
    let skewWarning: string | null = null;
    if (n >= 3 && skewRatio >= 1.6) {
      skewWarning = `Tree height (${height}) is ${skewRatio.toFixed(2)}× optimal (${idealHeight}). Sequential or nearly-sorted IDs (e.g., 25IC041 → 25IC042 → 25IC043) push unbalanced BST lookup toward O(n).`;
    } else if (n >= 3 && maxAbsBalance >= 3) {
      skewWarning = `Unbalanced subtree detected (max |balance factor| = ${maxAbsBalance}). A self-balancing AVL/Red-Black tree would keep |bf| ≤ 1.`;
    } else if (n >= 3 && sequentialRunMax >= 3) {
      skewWarning = `Detected a monotonically increasing run of ${sequentialRunMax} sequential IDs in insertion order, creating a right-skewed chain.`;
    }

    return {
      nodeCount: n,
      height,
      minLeafDepth: Number.isFinite(minLeafDepth) ? minLeafDepth : 0,
      idealHeight,
      skewRatio,
      rootKey: this.root.key,
      leftSubtreeSize,
      rightSubtreeSize,
      rootBalanceFactor,
      maxAbsBalanceFactor: maxAbsBalance,
      sequentialRunMax,
      isSkewed,
      skewWarning,
      insertionOrderSample: this.insertionHistory.slice(0, 12),
      sortedSample: this.inOrderKeys().slice(0, 12),
    };
  }
}

package bible

import (
	"sync"
	"time"
)

// Counting the chapters or the editions reads the whole translation store, and
// only the seed command changes the answer. A fresh seed shows up after this
// long, or on restart.
const cacheFor = 10 * time.Minute

type cache[T any] struct {
	mu    sync.Mutex
	items map[string]cached[T]
}

type cached[T any] struct {
	value T
	until time.Time
}

// get keeps what load finds. The key can come from the request, so what does not
// exist is never kept: the cache cannot outgrow the store.
func (c *cache[T]) get(key string, now time.Time, load func() (value T, found bool, err error)) (T, error) {
	c.mu.Lock()
	item, ok := c.items[key]
	c.mu.Unlock()
	if ok && now.Before(item.until) {
		return item.value, nil
	}

	value, found, err := load()
	if err != nil || !found {
		return value, err
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.items == nil {
		c.items = map[string]cached[T]{}
	}
	c.items[key] = cached[T]{value: value, until: now.Add(cacheFor)}
	return value, nil
}

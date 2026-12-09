<template>
  <div class="about-tab">
    <div class="product-hero">
      <div class="product-name">{{ $t('productName') }}</div>
      <p>{{ $t('aboutTagline') }}</p>
    </div>
    <div class="area-box">
      <div class="title">{{ $t('keyFeatures') }}</div>
      <p>{{ $t('aboutDescription') }}</p>
      <ul class="feature-list">
        <li>{{ $t('feature1') }}</li>
        <li>{{ $t('feature2') }}</li>
      </ul>
    </div>
    <div class="area-box">
      <div class="title">{{ $t('keyboardShortcuts') }}</div>
      <table class="shortcuts-table glass-inset">
        <thead>
          <tr>
            <th>{{ $t('key') }}</th>
            <th>{{ $t('action') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><code>Tab</code></td>
            <td>{{ $t('switchFocus') }}</td>
          </tr>
          <tr>
            <td><code>↓</code></td>
            <td>{{ $t('navigateDown') }}</td>
          </tr>
          <tr>
            <td><code>↑</code></td>
            <td>{{ $t('navigateUp') }}</td>
          </tr>
          <tr>
            <td><code>Enter</code></td>
            <td>{{ $t('openItem') }}</td>
          </tr>
          <tr>
            <td><code>/</code> or <code>s</code></td>
            <td>{{ $t('focusSearch') }}</td>
          </tr>
          <tr>
            <td><code>?</code></td>
            <td>{{ $t('openSettings') }}</td>
          </tr>
          <tr>
            <td><code>Esc</code></td>
            <td>{{ $t('clearSearch') }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="about-footer">
      <a href="https://github.com/fomoxx/tavre/issues" target="_blank" rel="noopener noreferrer">{{
        $t('feedback')
      }}</a>
    </div>
  </div>
</template>

<style lang="less" scoped>
.about-tab {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 0;
  font-family:
    Inter,
    -apple-system,
    BlinkMacSystemFont,
    'Segoe UI',
    'Helvetica Neue',
    Arial,
    sans-serif;
}

.product-hero {
  padding-bottom: 12px;
  border-bottom: 1px solid var(--glass-separator);

  p {
    margin: 4px 0 0;
    color: var(--text-sub);
    line-height: 1.5;
    font-size: 13.5px;
  }
}

.product-name {
  color: var(--text-main);
  font-size: 18px;
  font-weight: 700;
  line-height: 1.25;
}

.area-box {
  padding-bottom: 12px;
  border-bottom: 1px solid var(--glass-separator);

  .title {
    font-weight: 650;
    margin-bottom: 6px;
    font-size: 13px;
    color: var(--text-main);
  }

  p {
    margin: 0;
    font-size: 13px;
    color: var(--text-sub);
    line-height: 1.5;
  }
}

.feature-list {
  display: grid;
  gap: 5px;
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
  color: var(--text-main);
  font-size: 13px;

  li {
    position: relative;
    padding-left: 14px;
    line-height: 1.5;

    &::before {
      content: '';
      position: absolute;
      left: 0;
      top: 0.72em;
      width: 5px;
      height: 5px;
      border-radius: 50%;
      background: var(--text-main);
      opacity: 0.65;
      transform: translateY(-50%);
    }
  }
}

.shortcuts-table {
  width: 100%;
  font-size: 13px;
  border-collapse: separate;
  border-spacing: 0;
  border-radius: 12px;
  overflow: hidden;

  th,
  td {
    border: none;
    padding: 7px 14px;
    text-align: left;
  }

  th {
    background-color: var(--glass-sidebar-bg);
    font-weight: 550;
    color: var(--text-sub);
    font-size: 12.5px;
  }

  tbody td {
    border-top: 1px solid var(--glass-separator);
  }

  tr:hover td {
    background-color: var(--glass-row-hover);
  }

  code {
    background-color: var(--glass-control-bg);
    border: 1px solid var(--glass-control-border);
    padding: 2px 7px;
    border-radius: 6px;
    font-family: 'SF Mono', 'Consolas', 'Menlo', monospace;
    color: var(--text-main);
    font-size: 12px;
    font-weight: 500;
  }
}

.about-footer {
  font-size: 13px;

  a {
    color: var(--text-sub);
    text-decoration: none;

    &:hover {
      color: var(--text-main);
      text-decoration: underline;
    }
  }
}
</style>

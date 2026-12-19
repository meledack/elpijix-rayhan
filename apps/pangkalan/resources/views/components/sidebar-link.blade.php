@props(['href', 'active' => false, 'icon' => 'circle', 'badge' => null])

<a href="{{ $href }}"
   class="sidebar-link {{ $active ? 'active' : '' }}"
   @if ($active) aria-current="page" @endif>
    <span class="sidebar-link-icon">
        <x-icon :name="$icon" class="w-[18px] h-[18px]" />
    </span>
    <span class="flex-1 truncate">{{ $slot }}</span>
    @if ($badge)
        <span class="sidebar-badge">{{ $badge > 99 ? '99+' : $badge }}</span>
    @endif
</a>

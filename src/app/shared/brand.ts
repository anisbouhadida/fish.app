import { NgOptimizedImage } from '@angular/common';
import { Component } from '@angular/core';

@Component({
  selector: 'app-brand',
  imports: [NgOptimizedImage],
  template:
    '<img ngSrc="fish.svg" width="36" height="26" alt="" priority /> <span translate="no">Fish.app</span>',
  styleUrl: './brand.scss',
})
export class Brand {}
